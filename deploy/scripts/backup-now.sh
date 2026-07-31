#!/bin/sh

set -eu
. "$(dirname -- "$0")/lib.sh"

require_production_env

if ! compose ps --status running --services | grep -qx db; then
  printf 'The production database is not running; backup aborted.\n' >&2
  exit 1
fi

umask 077
mkdir -p "$BACKUP_ROOT/snapshots"
chmod 700 "$BACKUP_ROOT" "$BACKUP_ROOT/snapshots"

timestamp=$(date -u '+%Y%m%dT%H%M%SZ')
snapshot_name="disiplino-$timestamp"
snapshot_dir="$BACKUP_ROOT/snapshots/$snapshot_name"
temporary_dir="$BACKUP_ROOT/snapshots/.incomplete-$snapshot_name"

case "$temporary_dir" in
  "$BACKUP_ROOT"/snapshots/.incomplete-disiplino-*) ;;
  *)
    printf 'Unsafe temporary backup path: %s\n' "$temporary_dir" >&2
    exit 1
    ;;
esac

cleanup() {
  if [ -d "$temporary_dir" ]; then
    rm -rf -- "$temporary_dir"
  fi
}
trap cleanup EXIT HUP INT TERM

mkdir "$temporary_dir"

compose exec -T db sh -c \
  'exec pg_dump --format=custom --no-owner --no-acl --username="$POSTGRES_USER" --dbname="$POSTGRES_DB"' \
  >"$temporary_dir/database.dump"

docker run --rm \
  --volume disiplino_prod_media_data:/data:ro \
  postgres:17-alpine \
  tar -C /data -czf - . \
  >"$temporary_dir/media.tar.gz"

{
  printf 'created_at=%s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
  printf 'git_commit=%s\n' "$(git -C "$PROJECT_ROOT" rev-parse HEAD)"
  printf 'compose_project=disiplino-production\n'
  printf 'postgres_volume=disiplino_prod_postgres_data\n'
  printf 'media_volume=disiplino_prod_media_data\n'
} >"$temporary_dir/metadata.txt"

(
  cd "$temporary_dir"
  sha256sum database.dump media.tar.gz metadata.txt >SHA256SUMS
  sha256sum -c SHA256SUMS
)

mv "$temporary_dir" "$snapshot_dir"
trap - EXIT HUP INT TERM

printf 'Verified backup created: %s\n' "$snapshot_dir"
