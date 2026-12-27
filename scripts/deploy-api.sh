#!/usr/bin/env bash
# Deploys the Telemetry API on the VPS. Each release is built in its own
# folder, and the PM2 app's dist symlink is switched to it. Only the live
# release and the one before it are kept.
set -euo pipefail
umask 077

repo=${TELEMETRY_REPO:-https://github.com/atharvdange618/Telemetry.git}
api=${TELEMETRY_API_URL:-https://usetelemetry.hogyoku.cloud}
dashboard=${TELEMETRY_DASHBOARD_URL:-https://usetelemetry.vercel.app}
releases=${TELEMETRY_RELEASES:-/root/telemetry-releases}
legacy_root=${TELEMETRY_LEGACY_ROOT:-/root}
min_free_mb=${TELEMETRY_MIN_FREE_MB:-1500}
app_name=telemetry

die() { printf '%s\n' "$*" >&2; exit 1; }
# Keep the deploy lock away from the PM2 daemon.
pm2() { command pm2 "$@" 9>&-; }
say() { printf '==> %s\n' "$*"; }

usage() {
  cat <<'EOF'
Usage:
  deploy-api.sh deploy [REF] [--bundle FILE] [--migrate]
      Build REF (default: main) and switch the API to it.
      --bundle reads commits that are not on GitHub yet.
      --migrate applies pending migrations with .env.migrate.
  deploy-api.sh rollback   Switch back to the previous release.
  deploy-api.sh cleanup    Delete every release except the live and previous ones.
  deploy-api.sh status     Show the live and previous releases and free disk.
EOF
}

find_app_dir() {
  pm2 jlist | node -e '
    const fs = require("node:fs")
    const app = JSON.parse(fs.readFileSync(0, "utf8")).find(app => app.name === process.argv[1])
    if (!app || app.pm2_env.pm_exec_path !== app.pm2_env.pm_cwd + "/dist/server.js") {
      console.error("The PM2 app does not match the expected dist/server.js layout.")
      process.exit(1)
    }
    console.log(app.pm2_env.pm_cwd)
  ' "$app_name"
}

live_release() {
  [ -L "$app_dir/dist" ] || die "$app_dir/dist is not a symlink to a release."
  dirname "$(readlink -f "$app_dir/dist")"
}

previous_release() {
  local dir
  [ -f "$releases/previous" ] || return 0
  dir=$(cat "$releases/previous")
  if [ -f "$dir/dist/server.js" ]; then printf '%s\n' "$dir"; fi
}

free_mb() { df -Pm "$releases" | awk 'NR == 2 { print $4 }'; }

# Older one-off rollouts left releases in /root/telemetry-lNN.XXXXXX/app.
legacy_releases() {
  local dir
  for dir in "$legacy_root"/telemetry-l[0-9][0-9].*/app; do
    if [ -f "$dir/dist/server.js" ]; then printf '%s\n' "$dir"; fi
  done
}

managed_releases() {
  local dir
  for dir in "$releases"/release-*; do
    if [ -d "$dir" ]; then printf '%s\n' "$dir"; fi
  done
}

remove_release() {
  local dir=$1 parent
  [ "$dir" != "$(live_release)" ] || die "Refusing to delete the live release $dir."
  case $dir in
    "$releases"/release-*)
      rm -rf -- "$dir"
      ;;
    "$legacy_root"/telemetry-l[0-9][0-9].*/app)
      parent=$(dirname "$dir")
      rm -rf -- "$dir" "$parent"/*.patch
      # Keep any backups the old rollout saved next to the release.
      if [ -n "$(ls -A "$parent")" ]; then
        mkdir -p "$releases/backups"
        mv -- "$parent" "$releases/backups/"
      else
        rmdir -- "$parent"
      fi
      ;;
    *)
      die "Refusing to delete unknown folder $dir."
      ;;
  esac
  say "Deleted $dir"
}

cleanup() {
  local live previous dir
  live=$(live_release)
  previous=$(previous_release)
  # On the first run, keep the newest older legacy release as the rollback.
  if [ -z "$previous" ]; then
    previous=$(legacy_releases | grep -vxF "$live" | sort | tail -n 1 || true)
    if [ -n "$previous" ] && [[ $live == "$legacy_root"/telemetry-l* ]]; then
      printf '%s\n' "$previous" > "$releases/previous"
    else
      previous=
    fi
  fi
  while IFS= read -r dir; do
    [ -n "$dir" ] || continue
    if [ "$dir" = "$live" ] || [ "$dir" = "$previous" ]; then continue; fi
    remove_release "$dir"
  done < <(managed_releases; legacy_releases)
  if [ -d "$app_dir/.git" ]; then git -C "$app_dir" worktree prune || true; fi
}

point_dist_at() {
  local link="$app_dir/.dist-next"
  ln -sfn "$1/dist" "$link"
  mv -Tf "$link" "$app_dir/dist"
}

sync_public() {
  local src dest
  for src in "$1"/public/*; do
    [ -f "$src" ] || continue
    dest="$app_dir/public/$(basename "$src")"
    cp "$src" "$dest.next"
    if [ -e "$dest" ]; then
      chmod --reference="$dest" "$dest.next"
      chown --reference="$dest" "$dest.next"
    else
      chmod 644 "$dest.next"
    fi
    mv -f "$dest.next" "$dest"
  done
}

switch_to() {
  point_dist_at "$1"
  sync_public "$1"
  pm2 restart "$app_name" >/dev/null
}

status_of() { curl -sS --max-time 8 -o /dev/null -w '%{http_code}' "$@" || true; }

expect() {
  local want=$1 got
  shift
  got=$(status_of "$@")
  if [ "$got" != "$want" ]; then
    printf 'Check failed: %s returned %s, expected %s\n' "${*: -1}" "$got" "$want" >&2
    return 1
  fi
}

env_value() {
  node -e '
    const fs = require("node:fs")
    const [dotenv, file, key] = process.argv.slice(1)
    const value = require(dotenv).parse(fs.readFileSync(file))[key] || ""
    process.stdout.write(value)
  ' "$1/node_modules/dotenv" "$2" "$3"
}

verify() {
  local release=$1
  curl -fsS --max-time 5 --retry 8 --retry-delay 1 --retry-all-errors "$api/ready" >/dev/null || return 1
  expect 401 "$api/me" || return 1
  expect 200 -X POST -H "Origin: $dashboard" "$api/logout" || return 1
  expect 404 "$api/api/shared/deploy-check" || return 1
  expect 200 "$api/analytics.js" || return 1
  if [ -n "$(env_value "$release" "$app_dir/.env" ALERT_WEBHOOK_URL)" ]; then
    curl -fsS --max-time 5 --retry 8 --retry-delay 1 --retry-all-errors "$api/health/ingestion-alerts" >/dev/null || return 1
  fi
}

check_env() {
  pm2 jlist | node -e '
    const fs = require("node:fs")
    const [release, appDir, name] = process.argv.slice(1)
    const app = JSON.parse(fs.readFileSync(0, "utf8")).find(app => app.name === name)
    const dotenv = require(release + "/node_modules/dotenv")
    const env = { ...dotenv.parse(fs.readFileSync(appDir + "/.env")), ...app.pm2_env.env }
    require(release + "/dist/lib/env").validateEnv(env)
  ' "$1" "$app_dir" "$app_name"
}

handle_migrations() {
  local release=$1 apply=$2 url pending
  [ -f "$app_dir/.env.migrate" ] || die "Missing $app_dir/.env.migrate, which holds the owner database URL."
  url=$(env_value "$release" "$app_dir/.env.migrate" DATABASE_URL)
  [ -n "$url" ] || die ".env.migrate has no DATABASE_URL."
  # shellcheck disable=SC2016
  pending=$(cd "$release" && DATABASE_URL=$url node -e '
    const fs = require("node:fs")
    const { PrismaClient } = require("./generated/prisma")
    const prisma = new PrismaClient()
    ;(async () => {
      const rows = await prisma.$queryRaw`SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`
      const done = new Set(rows.map(row => row.migration_name))
      const names = fs.readdirSync("prisma/migrations").filter(name => /^\d/.test(name) && !done.has(name))
      process.stdout.write(names.join(" "))
      await prisma.$disconnect()
    })().catch(error => { console.error("Could not read migrations: " + (error.code || error.name)); process.exit(1) })
  ')
  [ -n "$pending" ] || return 0
  [ "$apply" = 1 ] || die "Pending migrations: $pending. Back up the database, then rerun with --migrate."
  say "Applying migrations: $pending"
  (cd "$release" && DATABASE_URL=$url npm exec --no -- prisma migrate deploy)
}

fetch_source() {
  local release=$1 ref=$2 bundle=$3
  git init --quiet "$release"
  git -C "$release" remote add origin "$repo"
  if [ -n "$bundle" ]; then
    git -C "$release" fetch --quiet origin main
    git -C "$release" fetch --quiet "$bundle" "refs/heads/*:refs/bundle/*"
    git -C "$release" checkout --quiet --detach "refs/bundle/$ref"
  elif [[ $ref =~ ^[0-9a-f]{40}$ ]]; then
    git -C "$release" fetch --quiet --depth 1 origin "$ref"
    git -C "$release" checkout --quiet --detach FETCH_HEAD
  else
    git -C "$release" fetch --quiet --depth 1 origin "refs/heads/$ref"
    git -C "$release" checkout --quiet --detach FETCH_HEAD
  fi
}

# Runs on exit during a deploy. Restores the old release if the new one
# went live, and removes the failed build.
on_deploy_exit() {
  local status=$?
  trap - EXIT
  cd /
  if [ "$status" -ne 0 ] && [ -n "${new_release:-}" ]; then
    if [ "$(live_release)" = "$new_release" ]; then
      say "Deploy failed. Restoring $old_release"
      switch_to "$old_release"
    fi
    rm -rf -- "$new_release"
  fi
  exit "$status"
}

deploy() {
  local ref=main bundle='' migrate=0 commit
  while [ $# -gt 0 ]; do
    case $1 in
      --bundle) [ $# -ge 2 ] || die "--bundle needs a file."; bundle=$(readlink -f "$2"); shift 2 ;;
      --migrate) migrate=1; shift ;;
      -*) die "Unknown option $1." ;;
      *) ref=$1; shift ;;
    esac
  done
  if [ -n "$bundle" ] && [ ! -f "$bundle" ]; then die "Bundle $bundle not found."; fi

  old_release=$(live_release)
  cleanup
  [ "$(free_mb)" -ge "$min_free_mb" ] || die "Only $(free_mb) MB free. A deploy needs $min_free_mb MB."

  new_release="$releases/release-$(date +%Y%m%d-%H%M%S)"
  [ ! -e "$new_release" ] || die "$new_release already exists."
  trap on_deploy_exit EXIT
  trap 'exit 130' INT TERM

  say "Fetching $ref"
  fetch_source "$new_release" "$ref" "$bundle"
  commit=$(git -C "$new_release" rev-parse HEAD)
  printf '%s\n' "$commit" > "$new_release/.release-commit"

  say "Building $commit"
  cd "$new_release"
  npm ci --include=dev --no-audit --no-fund
  npm run build
  [ -f dist/server.js ] || die "The build did not produce dist/server.js."
  check_env "$new_release"
  handle_migrations "$new_release" "$migrate"
  npm prune --omit=dev --no-audit --no-fund
  rm -rf .git dashboard docs
  cd /

  say "Switching to $new_release"
  switch_to "$new_release"
  verify "$new_release"

  trap - EXIT INT TERM
  printf '%s\n' "$old_release" > "$releases/previous"
  cleanup
  if [ -f "$new_release/scripts/deploy-api.sh" ]; then
    install -m 700 "$new_release/scripts/deploy-api.sh" "$releases/deploy-api.sh.next"
    mv -f "$releases/deploy-api.sh.next" "$releases/deploy-api.sh"
  fi
  say "Live: $commit. Rollback target: $old_release. Free disk: $(free_mb) MB."
}

rollback() {
  local live previous
  live=$(live_release)
  previous=$(previous_release)
  [ -n "$previous" ] && [ "$previous" != "$live" ] || die "No previous release to roll back to."
  say "Rolling back to $previous"
  switch_to "$previous"
  printf '%s\n' "$live" > "$releases/previous"
  verify "$previous"
  say "Live: $previous"
}

status() {
  local live previous
  live=$(live_release)
  previous=$(previous_release)
  printf 'Live:     %s %s\n' "$live" "$(cat "$live/.release-commit" 2>/dev/null || true)"
  printf 'Previous: %s\n' "${previous:-none}"
  printf 'Free:     %s MB\n' "$(free_mb)"
}

main() {
  local command=${1:-}
  case $command in
    deploy|rollback|cleanup|status) shift ;;
    *) usage; exit 1 ;;
  esac
  mkdir -p "$releases"
  releases=$(readlink -f "$releases")
  legacy_root=$(readlink -f "$legacy_root")
  exec 9>"$releases/.lock"
  flock -n 9 || die "Another deploy is running."
  app_dir=$(find_app_dir)
  [ -f "$app_dir/.env" ] || die "Missing $app_dir/.env."
  "$command" "$@"
}

main "$@"
