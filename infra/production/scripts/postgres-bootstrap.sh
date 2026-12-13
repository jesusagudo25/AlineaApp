#!/bin/bash
set -Eeuo pipefail
export ALINEA_OWNER_PASSWORD="$(cat /run/secrets/postgres_owner_password)"
export ALINEA_APP_PASSWORD="$(cat /run/secrets/postgres_app_password)"
[[ $ALINEA_OWNER_PASSWORD =~ ^[a-f0-9]{64}$ && $ALINEA_APP_PASSWORD =~ ^[a-f0-9]{64}$ ]]
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv owner_password ALINEA_OWNER_PASSWORD
\getenv app_password ALINEA_APP_PASSWORD
CREATE ROLE alinea_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'owner_password';
CREATE ROLE alinea_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'app_password';
ALTER DATABASE alinea OWNER TO alinea_owner;
REVOKE ALL ON DATABASE alinea FROM PUBLIC;
GRANT CONNECT ON DATABASE alinea TO alinea_app;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO alinea_owner;
GRANT USAGE ON SCHEMA public TO alinea_app;
SQL
unset ALINEA_OWNER_PASSWORD ALINEA_APP_PASSWORD
