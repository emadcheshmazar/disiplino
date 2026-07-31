#!/bin/sh

set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PROJECT_ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd)
ENV_FILE=${ENV_FILE:-"$PROJECT_ROOT/.env.production"}
COMPOSE_FILE=${COMPOSE_FILE:-"$PROJECT_ROOT/compose.production.yml"}
BACKUP_ROOT=${BACKUP_ROOT:-/srv/disiplino/backups}

compose() {
  docker compose \
    --env-file "$ENV_FILE" \
    --file "$COMPOSE_FILE" \
    "$@"
}

require_production_env() {
  if [ ! -f "$ENV_FILE" ]; then
    printf 'Missing production environment file: %s\n' "$ENV_FILE" >&2
    exit 1
  fi

  if grep -Eq '^[A-Za-z_][A-Za-z0-9_]*=.*CHANGE_ME' "$ENV_FILE"; then
    printf 'Production environment still contains CHANGE_ME placeholders.\n' >&2
    exit 1
  fi

  if [ "$(stat -c '%a' "$ENV_FILE")" != "600" ]; then
    printf 'Production environment must have mode 0600: %s\n' "$ENV_FILE" >&2
    exit 1
  fi

  compose config --quiet
}

ensure_production_volumes() {
  for volume in disiplino_prod_postgres_data disiplino_prod_media_data; do
    if ! docker volume inspect "$volume" >/dev/null 2>&1; then
      docker volume create \
        --label app=disiplino \
        --label environment=production \
        --label protected=true \
        "$volume" >/dev/null
      printf 'Created protected volume: %s\n' "$volume"
    fi
  done
}

require_clean_git_tree() {
  if [ -n "$(git -C "$PROJECT_ROOT" status --porcelain)" ]; then
    printf 'Deployment stopped because the Git worktree is not clean.\n' >&2
    git -C "$PROJECT_ROOT" status --short >&2
    exit 1
  fi
}
