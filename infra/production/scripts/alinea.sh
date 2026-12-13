#!/bin/bash
# Run as root on the Linux host. Never source private configuration as shell code.
set -Eeuo pipefail
umask 077
APP_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
die() { echo "$*" >&2; exit 1; }
[[ $EUID == 0 ]] || die 'Use sudo bash scripts/alinea.sh ...'
for tool in docker openssl age tar sha256sum flock; do command -v "$tool" >/dev/null || die "Missing tool: $tool"; done
exec 9>"$APP_DIR/.operation.lock"
flock -n 9 || die 'Another Alinea operation is running'
load_env() {
  [[ -f $APP_DIR/.env ]] || die 'Copy .env.example to .env and configure it first'
  while IFS='=' read -r key value || [[ -n ${key:-} ]]; do
    [[ -z $key || $key == \#* ]] && continue
    [[ $key =~ ^[A-Z][A-Z0-9_]*$ && $value != *$'\r'* ]] || die 'Invalid dotenv line'
    if [[ $value == \"*\" || $value == \'*\' ]]; then value=${value:1:${#value}-2}; fi
    export "$key=$value"
  done <"$APP_DIR/.env"
}
compose() {
  local extra=()
  [[ ! -f $APP_DIR/compose.isolated.yml ]] || extra=(-f "$APP_DIR/compose.isolated.yml")
  docker compose --project-directory "$APP_DIR" --env-file "$APP_DIR/.env" -f "$APP_DIR/compose.prod.yml" "${extra[@]}" "$@"
}
set_env() {
  local key=$1 value=$2 tmp
  tmp=$(mktemp "$APP_DIR/.env.XXXXXX")
  awk -F= -v k="$key" '$1 != k { print }' "$APP_DIR/.env" >"$tmp"
  printf '%s=%s\n' "$key" "$value" >>"$tmp"
  chmod 600 "$tmp"; mv -- "$tmp" "$APP_DIR/.env"
  export "$key=$value"
}
psql_admin() { compose exec -T alinea-postgres psql -X -U postgres -d alinea -v ON_ERROR_STOP=1 "$@"; }
grants() {
  psql_admin <<'SQL'
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO alinea_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO alinea_app;
REVOKE INSERT, UPDATE, DELETE ON "CONFIG_GENERAL", "__EFMigrationsHistory" FROM alinea_app;
REVOKE CREATE ON SCHEMA public FROM alinea_app;
SQL
}
schema() { psql_admin -Atc 'SELECT "MigrationId" FROM "__EFMigrationsHistory" ORDER BY 1;'; }
fingerprint() {
  psql_admin -At <<'SQL'
SELECT format('SELECT %L, count(*), md5(coalesce(string_agg(md5(row_to_json(t)::text),'''' ORDER BY md5(row_to_json(t)::text)),'''')) FROM %I.%I t;', tablename, schemaname, tablename) FROM pg_tables WHERE schemaname='public' ORDER BY tablename
\gexec
SQL
}
key_fingerprint() { compose --profile ops run --rm --no-deps -T --user 0 --entrypoint sh admin -c 'cd /app/keys; find . -type f -exec sha256sum {} \; | sort'; }
check_config() {
  [[ ${PUBLIC_HOST:-} == alinea.agudobotcloud.tech ]] || die 'Unexpected public domain'
  [[ ${CLOUDFLARED_IP:-} =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || die 'Set the exact cloudflared IPv4 in lab_net'
  [[ ${COMPOSE_PROJECT_NAME:-} == alinea-prod || ${COMPOSE_PROJECT_NAME:-} == alinea-restore-* || ${COMPOSE_PROJECT_NAME:-} == alinea02f2-* ]] || die 'Unexpected project name'
  compose config --quiet
}
install_local() {
  [[ -f $APP_DIR/.env ]] || cp -- "$APP_DIR/.env.example" "$APP_DIR/.env"
  chmod 600 "$APP_DIR/.env"
  [[ ! -d $APP_DIR/secrets ]] || die 'Secrets already exist; installation will not replace them'
  install -d -m 700 "$APP_DIR/secrets"
  local admin owner app
  admin=$(openssl rand -hex 32); owner=$(openssl rand -hex 32); app=$(openssl rand -hex 32)
  printf '%s' "$admin" >"$APP_DIR/secrets/postgres_admin_password"
  printf '%s' "$owner" >"$APP_DIR/secrets/postgres_owner_password"
  printf '%s' "$app" >"$APP_DIR/secrets/postgres_app_password"
  printf 'Host=alinea-postgres;Database=alinea;Username=alinea_app;Password=%s;Maximum Pool Size=20;Timeout=15;Command Timeout=10;Internal Command Timeout=30;GSS Encryption Mode=Disable' "$app" >"$APP_DIR/secrets/api_connection"
  printf 'Host=alinea-postgres;Database=alinea;Username=alinea_owner;Password=%s;Maximum Pool Size=5;Timeout=60;Command Timeout=120;Internal Command Timeout=60;GSS Encryption Mode=Disable' "$owner" >"$APP_DIR/secrets/owner_connection"
  openssl rand -hex 32 | tr -d '\n' >"$APP_DIR/secrets/otp_key"
  : >"$APP_DIR/secrets/brevo_key"
  chmod 400 "$APP_DIR"/secrets/*
  chown 999:999 "$APP_DIR"/secrets/postgres_*_password
  chown 1654:1654 "$APP_DIR"/secrets/{api_connection,owner_connection,otp_key,brevo_key}
  echo 'New Linux secrets generated locally; no credentials printed. Configure .env and set-brevo-key next.'
}
start_app() {
  check_config
  [[ ${BREVO_EMAIL_SENDING_ENABLED:-false} == false ]] || die 'Initial start requires sending disabled; activate separately after approval'
  compose up -d --wait --wait-timeout 240 alinea-postgres
  compose --profile ops run --rm -T migrate
  grants
  [[ $(psql_admin -Atc 'SELECT "Valor" FROM "CONFIG_GENERAL" WHERE "Clave"='\''ACCESO_PROTEGIDO'\'';') == YES ]] || die 'Protected access is not YES'
  if [[ ${1:-} == --hold-frontend ]]; then
    compose up -d --wait --wait-timeout 300 alinea-api
    echo 'Frontend remains stopped for operator validation; no public traffic reopened.'
  else
    compose up -d --wait --wait-timeout 300 alinea-api alinea-frontend
  fi
  echo 'Stack healthy. No tunnel/DNS changes and no email sent.'
}
backup() (
  [[ ${AGE_RECIPIENT:-} == age1* ]] || die 'Set the external age PUBLIC recipient first'
  if [[ ${1:-} == --require-external ]]; then
    [[ -n ${EXTERNAL_BACKUP_DIR:-} ]] && mountpoint -q "$EXTERNAL_BACKUP_DIR" || die 'External backup mount unavailable; nothing changed'
  fi
  local_work=$(mktemp -d /tmp/alinea-backup.XXXXXXXX)
  running=$(compose ps --status running --services)
  api_id=$(compose ps -q alinea-api)
  frontend_id=$(compose ps -q alinea-frontend)
  finish_backup() {
    [[ $local_work == /tmp/alinea-backup.* && -d $local_work ]] && rm -rf -- "$local_work"
    if grep -qx alinea-api <<<"$running"; then docker start "$api_id" >/dev/null || true; fi
    if grep -qx alinea-frontend <<<"$running"; then docker start "$frontend_id" >/dev/null || true; fi
  }
  trap finish_backup EXIT
  compose stop alinea-frontend alinea-api >&2
  compose exec -T alinea-postgres pg_dump -U postgres -d alinea -Fc --no-owner --no-privileges >"$local_work/database.dump"
  compose --profile ops run --rm --no-deps -T --user 0 --entrypoint tar admin -C /app/keys -cf - . >"$local_work/auth-keys.tar"
  fingerprint >"$local_work/fingerprint.tsv"
  key_fingerprint >"$local_work/keys.sha256"
  cp -- "$APP_DIR/.env" "$local_work/environment"
  cp -- "$APP_DIR/compose.prod.yml" "$local_work/compose.prod.yml"
  cp -a -- "$APP_DIR/scripts" "$local_work/scripts"
  cp -a -- "$APP_DIR/secrets" "$local_work/secrets"
  (cd "$local_work"; sha256sum database.dump auth-keys.tar environment compose.prod.yml fingerprint.tsv keys.sha256 secrets/* scripts/* >SHA256SUMS)
  install -d -m 700 "${BACKUP_DIR:?Set BACKUP_DIR}"
  out="$BACKUP_DIR/alinea-$(date -u +%Y%m%dT%H%M%SZ)-$(openssl rand -hex 3).tar.age"
  tar -C "$local_work" -cf - . | age -r "$AGE_RECIPIENT" -o "$out.partial"
  mv -- "$out.partial" "$out"; chmod 600 "$out"
  (cd "$BACKUP_DIR"; sha256sum "$(basename "$out")" >"$(basename "$out").sha256")
  if [[ -n ${EXTERNAL_BACKUP_DIR:-} ]] && mountpoint -q "$EXTERNAL_BACKUP_DIR"; then
    cp -- "$out" "$out.sha256" "$EXTERNAL_BACKUP_DIR/"
    (cd "$EXTERNAL_BACKUP_DIR"; sha256sum -c "$(basename "$out").sha256" >&2)
  else echo 'External copy NOT completed; configure a separate mounted destination before enabling daily backup.' >&2; fi
  printf '%s\n' "$out"
)
restore() (
  archive=$(realpath -- "${1:?Encrypted archive required}")
  identity=$(realpath -- "${2:?External age identity path required}")
  project=${3:?New alinea-restore-* project required}
  prefix=${4:?Unused three-octet subnet prefix required}
  [[ $project =~ ^alinea-restore-[a-z0-9-]+$ && $prefix =~ ^([0-9]{1,3}\.){2}[0-9]{1,3}$ ]] || die 'Invalid isolated restore target'
  target="$APP_DIR/restores/$project"
  [[ ! -e $target ]] || die 'Restore target exists; nothing overwritten'
  work=$(mktemp -d /tmp/alinea-restore.XXXXXXXX)
  trap '[[ $work == /tmp/alinea-restore.* && -d $work ]] && rm -rf -- "$work"' EXIT
  age -d -i "$identity" -o "$work/payload.tar" "$archive"
  tar -tf "$work/payload.tar" | awk '/(^\/|(^|\/)\.\.(\/|$))/ {bad=1} END{exit bad}' || die 'Unsafe archive paths'
  # Only files/directories produced by this backup format; reject links/devices.
  tar -tvf "$work/payload.tar" | awk 'substr($0,1,1)!="-" && substr($0,1,1)!="d" {bad=1} END{exit bad}' || die 'Unsupported archive entries'
  mkdir "$work/content"; tar -xf "$work/payload.tar" -C "$work/content"
  (cd "$work/content"; sha256sum -c SHA256SUMS >/dev/null)
  install -d -m 700 "$target/scripts"
  cp -- "$work/content/compose.prod.yml" "$target/compose.prod.yml"
  cp -- "$work/content"/scripts/* "$target/scripts/"
  cp -- "$work/content/environment" "$target/.env"
  cp -a -- "$work/content/secrets" "$target/secrets"
  APP_DIR=$target
  load_env
  set_env COMPOSE_PROJECT_NAME "$project"
  set_env WEB_SUBNET "$prefix.0/28"; set_env WEB_FRONTEND_IP "$prefix.2"; set_env WEB_API_IP "$prefix.3"
  set_env BREVO_EMAIL_SENDING_ENABLED false
  cat >"$target/compose.isolated.yml" <<'YAML'
services:
  alinea-frontend:
    networks: !override
      web: { ipv4_address: '${WEB_FRONTEND_IP}' }
networks:
  lab_net: !override
    internal: true
YAML
  compose up -d --wait --wait-timeout 240 alinea-postgres
  compose exec -T alinea-postgres pg_restore -U postgres --role=alinea_owner -d alinea --exit-on-error --no-owner --no-privileges <"$work/content/database.dump"
  grants
  compose --profile ops run --rm --no-deps -T --user 0 --entrypoint sh admin -c 'tar -xf - -C /app/keys; chown -R 1654:1654 /app/keys; chmod 700 /app/keys' <"$work/content/auth-keys.tar"
  fingerprint >"$work/restored.tsv"; cmp "$work/content/fingerprint.tsv" "$work/restored.tsv"
  key_fingerprint >"$work/restored-keys.sha256"; cmp "$work/content/keys.sha256" "$work/restored-keys.sha256"
  compose up -d --wait --wait-timeout 300 alinea-api alinea-frontend
  printf 'Database and Data Protection fingerprints match; API/frontend healthy; email disabled.\n' >"$target/RESTORE-VERIFIED"
  echo "Verified isolated restore: $target. No production routing changed; volumes retained."
)
load_images() {
  local release
  release=$(realpath -- "${1:?Release directory required}")
  (cd "$release"; sha256sum -c SHA256SUMS)
  for name in alinea-api alinea-frontend alinea-postgres; do docker load -i "$release/images/$name.tar"; done
}
rollback() {
  local checkpoint current
  checkpoint=$(realpath -- "${1:?Checkpoint directory required}")
  [[ $checkpoint == "$APP_DIR"/.rollback/* && -f $checkpoint/schema.txt ]] || die 'Unknown checkpoint'
  current=$(schema)
  [[ $current == "$(cat "$checkpoint/schema.txt")" ]] || die 'Schema changed: do not downgrade images. Restore encrypted backup into a NEW project and review switch manually.'
  compose stop alinea-frontend alinea-api
  cp -- "$checkpoint/.env" "$APP_DIR/.env"
  cp -- "$checkpoint/compose.prod.yml" "$APP_DIR/compose.prod.yml"
  cp -- "$checkpoint"/scripts/*.sh "$APP_DIR/scripts/"
  load_env
  set_env BREVO_EMAIL_SENDING_ENABLED false
  compose up -d --no-deps --wait --wait-timeout 300 alinea-api alinea-frontend
  echo 'Previous images restored without database downgrade; sending disabled. Validate before reopening traffic.'
}
case ${1:-help} in
  install) install_local ;;
  *) load_env
    case ${1:-help} in
      set-brevo-key)
        read -r -s -p 'Production Brevo API key (hidden): ' key; echo >&2
        [[ -n $key && $key != *$'\r'* && $key != *$'\n'* ]] || die 'Invalid key'
        printf '%s' "$key" >"$APP_DIR/secrets/brevo_key"; chown 1654:1654 "$APP_DIR/secrets/brevo_key"; chmod 400 "$APP_DIR/secrets/brevo_key"; unset key ;;
      load-images) load_images "${2:?Release directory required}" ;;
      start) start_app ;;
      backup) backup "${2:-}" ;;
      restore) restore "${2:?}" "${3:?}" "${4:?}" "${5:?}" ;;
      rollback) rollback "${2:?}" ;;
      update)
        [[ -z ${3:-} || ${3:-} == --hold-frontend ]] || die 'Only --hold-frontend is supported after the release path'
        release=$(realpath -- "${2:?Release directory required}")
        load_images "$release"
        next_postgres=$(sed -n 's/^POSTGRES_IMAGE=//p' "$release/images.env")
        current_major=$(docker image inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$POSTGRES_IMAGE" | sed -n 's/^PG_MAJOR=//p')
        next_major=$(docker image inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$next_postgres" | sed -n 's/^PG_MAJOR=//p')
        [[ -n $current_major && $current_major == "$next_major" ]] || die 'PostgreSQL major upgrade requires a separately reviewed migration; nothing stopped'
        checkpoint="$APP_DIR/.rollback/$(date -u +%Y%m%dT%H%M%SZ)"
        install -d -m 700 "$checkpoint/scripts"
        backup --require-external >"$checkpoint/backup-path.txt"
        schema >"$checkpoint/schema.txt"
        cp -- "$APP_DIR/.env" "$APP_DIR/compose.prod.yml" "$checkpoint/"
        cp -- "$APP_DIR"/scripts/*.sh "$checkpoint/scripts/"
        compose stop alinea-frontend alinea-api
        cp -- "$release/apps/alinea/compose.prod.yml" "$APP_DIR/compose.prod.yml"
        cp -- "$release"/apps/alinea/scripts/*.sh "$APP_DIR/scripts/"
        while IFS='=' read -r key value; do
          [[ $key == API_IMAGE || $key == FRONTEND_IMAGE || $key == POSTGRES_IMAGE ]] || die 'Unexpected image setting'
          set_env "$key" "$value"
        done <"$release/images.env"
        set_env BREVO_EMAIL_SENDING_ENABLED false
        start_app "${3:-}"
        echo "Checkpoint: $checkpoint. Retain old images and backup; no volumes removed." ;;
      allow-phone|associate-email|revoke-phone|disable-user|enable-user|unlink-email)
        read -r -s -p 'Phone E.164 (hidden): ' phone; echo >&2
        [[ -n $phone ]] || die 'Phone required'
        email=''
        if [[ $1 == associate-email ]]; then read -r -s -p 'Authorized email (hidden): ' email; echo >&2; fi
        # Values travel through stdin to the one-off process, never Docker Config.Env or argv.
        printf '%s\n%s\n' "$phone" "$email" | compose --profile ops run --rm --no-deps -T --entrypoint sh admin -c 'IFS= read -r ALINEA_ADMIN_PHONE; IFS= read -r ALINEA_ADMIN_EMAIL; export ALINEA_ADMIN_PHONE ALINEA_ADMIN_EMAIL; exec dotnet Alinea.Api.dll "$1"' sh "--$1"
        unset phone email ;;
      status) compose ps ;;
      *) die 'Commands: install, set-brevo-key, load-images RELEASE, start, status, allow-phone, associate-email, backup [--require-external], restore ARCHIVE IDENTITY NEW_PROJECT SUBNET_PREFIX, update RELEASE [--hold-frontend], rollback CHECKPOINT' ;;
    esac ;;
esac
