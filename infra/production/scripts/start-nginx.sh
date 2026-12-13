#!/bin/sh
set -eu
test "$PUBLIC_HOST" = 'alinea.agudobotcloud.tech'
case "$CLOUDFLARED_IP" in ''|*[!0-9.]*) echo 'Explicit cloudflared IPv4 required' >&2; exit 1;; esac
envsubst '${PUBLIC_HOST} ${CLOUDFLARED_IP}' </etc/nginx/nginx.prod.template >/tmp/nginx.conf
nginx -t -c /tmp/nginx.conf
exec nginx -c /tmp/nginx.conf -g 'daemon off;'
