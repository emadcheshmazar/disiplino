#!/bin/sh

set -eu
. "$(dirname -- "$0")/lib.sh"

require_production_env
require_clean_git_tree
ensure_production_volumes

cd "$PROJECT_ROOT"

printf 'Building production images...\n'
compose build backend frontend

printf 'Starting PostgreSQL...\n'
compose up --detach --wait db

printf 'Taking a verified pre-migration backup...\n'
sh "$SCRIPT_DIR/backup-now.sh"

printf 'Applying database migrations...\n'
compose run --rm migrate

printf 'Preparing the media volume permissions...\n'
compose run --rm init-media

printf 'Starting application services...\n'
compose up --detach --wait --remove-orphans backend frontend

sh "$SCRIPT_DIR/verify-production.sh"
