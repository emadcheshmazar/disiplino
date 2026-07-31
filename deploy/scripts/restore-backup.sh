#!/bin/sh

set -eu
. "$(dirname -- "$0")/lib.sh"

require_production_env

if [ "$#" -ne 1 ]; then
  printf 'Usage: CONFIRM_RESTORE=disiplino sh %s SNAPSHOT_NAME\n' "$0" >&2
  exit 1
fi

snapshot_name=$1
case "$snapshot_name" in
  disiplino-[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z) ;;
  *)
    printf 'Invalid snapshot name: %s\n' "$snapshot_name" >&2
    exit 1
    ;;
esac

snapshot_dir="$BACKUP_ROOT/snapshots/$snapshot_name"
if [ ! -d "$snapshot_dir" ]; then
  printf 'Snapshot does not exist: %s\n' "$snapshot_dir" >&2
  exit 1
fi

(
  cd "$snapshot_dir"
  sha256sum -c SHA256SUMS
)

if [ "${CONFIRM_RESTORE:-}" != "disiplino" ]; then
  printf 'Restore is destructive. Set CONFIRM_RESTORE=disiplino to continue.\n' >&2
  exit 1
fi

printf 'Creating a safety backup before restore...\n'
sh "$SCRIPT_DIR/backup-now.sh"

printf 'Stopping application traffic to the database...\n'
compose stop frontend backend
compose up --detach --wait db

printf 'Replacing the Disiplino database...\n'
compose exec -T db sh -c \
  'dropdb --if-exists --force --username="$POSTGRES_USER" "$POSTGRES_DB" && createdb --username="$POSTGRES_USER" "$POSTGRES_DB"'
compose exec -T db sh -c \
  'exec pg_restore --exit-on-error --no-owner --no-acl --username="$POSTGRES_USER" --dbname="$POSTGRES_DB"' \
  <"$snapshot_dir/database.dump"

printf 'Replacing the Disiplino media volume...\n'
docker run --rm --interactive \
  --volume disiplino_prod_media_data:/data \
  postgres:17-alpine \
  sh -c \
  'find /data -mindepth 1 -maxdepth 1 -exec rm -rf -- {} + && gzip -dc | tar -C /data -xf -' \
  <"$snapshot_dir/media.tar.gz"

compose run --rm migrate
compose run --rm init-media
compose up --detach --wait backend frontend
sh "$SCRIPT_DIR/verify-production.sh"

printf 'Restore completed from snapshot: %s\n' "$snapshot_name"
