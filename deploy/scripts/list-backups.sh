#!/bin/sh

set -eu
. "$(dirname -- "$0")/lib.sh"

snapshots_dir="$BACKUP_ROOT/snapshots"

if [ ! -d "$snapshots_dir" ]; then
  printf 'No backup directory exists yet: %s\n' "$snapshots_dir"
  exit 0
fi

found=false
for snapshot_dir in "$snapshots_dir"/disiplino-*; do
  if [ ! -d "$snapshot_dir" ]; then
    continue
  fi
  found=true
  printf '%s: ' "$(basename "$snapshot_dir")"
  if (
    cd "$snapshot_dir"
    sha256sum -c SHA256SUMS >/dev/null 2>&1
  ); then
    printf 'checksum-ok\n'
  else
    printf 'checksum-failed\n'
  fi
done

if [ "$found" = false ]; then
  printf 'No completed Disiplino backups found.\n'
fi
