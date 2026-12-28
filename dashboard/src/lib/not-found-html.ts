// Vercel serves 404.html with a 404 status for unknown paths. Reusing the
// app shell lets the router render NotFoundPage there.
export function notFoundHtml(indexHtml: string): string {
  return indexHtml
    .replace(/<title>[^<]*<\/title>/, "<title>Page not found | Telemetry</title>")
    .replace(/<meta name="robots" content="[^"]*"\s*\/?>/, '<meta name="robots" content="noindex, nofollow" />');
}
