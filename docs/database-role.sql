-- Creates telemetry_app, a role the API can run as. It can read and write
-- rows in the app tables but cannot create, alter, or drop tables.
--
-- Run as a Postgres superuser, connected to the Telemetry database, with
-- owner set to the role that owns the tables and runs migrations:
--
--   psql -d telemetry -v owner=telemetry -f docs/database-role.sql
--
-- Safe to run again. Set the role's password afterwards with \password.

\set ON_ERROR_STOP on

BEGIN;

SELECT 'CREATE ROLE telemetry_app LOGIN'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'telemetry_app')
\gexec

ALTER ROLE telemetry_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;

SELECT format('GRANT CONNECT ON DATABASE %I TO telemetry_app', current_database())
\gexec

-- Postgres 14 and older let every role create tables in public.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO :"owner";
GRANT USAGE ON SCHEMA public TO telemetry_app;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM telemetry_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO telemetry_app;
REVOKE ALL ON TABLE public."_prisma_migrations" FROM telemetry_app;

-- Tables that future migrations create get the same access.
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner" IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO telemetry_app;

COMMIT;
