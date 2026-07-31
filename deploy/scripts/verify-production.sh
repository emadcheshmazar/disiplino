#!/bin/sh

set -eu
. "$(dirname -- "$0")/lib.sh"

require_production_env

compose ps

for service in db backend frontend; do
  if ! compose ps --status running --services | grep -qx "$service"; then
    printf 'Required service is not running: %s\n' "$service" >&2
    exit 1
  fi
done

frontend_endpoint=$(compose port frontend 3000 | tail -n 1)
if [ -z "$frontend_endpoint" ]; then
  printf 'Frontend has no published loopback endpoint.\n' >&2
  exit 1
fi

case "$frontend_endpoint" in
  127.0.0.1:*) ;;
  *)
    printf 'Frontend is not bound exclusively to IPv4 loopback: %s\n' "$frontend_endpoint" >&2
    exit 1
    ;;
esac

frontend_port=${frontend_endpoint##*:}
connect_host=${VERIFY_CONNECT_HOST:-127.0.0.1}
connect_endpoint="$connect_host:$frontend_port"

db_container_id=$(compose ps --quiet db)
db_port_bindings=$(docker inspect --format '{{json .HostConfig.PortBindings}}' "$db_container_id")
case "$db_port_bindings" in
  '{}'|'null') ;;
  *)
    printf 'PostgreSQL unexpectedly has published host ports: %s\n' "$db_port_bindings" >&2
    exit 1
    ;;
esac

curl --fail --silent --show-error --max-time 15 "http://$connect_endpoint/healthz" >/dev/null
curl --fail --silent --show-error --max-time 15 \
  "http://$connect_endpoint/api/v1/health/ready" >/dev/null

if [ "$#" -gt 0 ]; then
  public_base_url=${1%/}
  curl --fail --silent --show-error --max-time 20 "$public_base_url/" >/dev/null
  curl --fail --silent --show-error --max-time 20 \
    "$public_base_url/api/v1/health/ready" >/dev/null
fi

printf 'Production verification passed at %s.\n' "$frontend_endpoint"
