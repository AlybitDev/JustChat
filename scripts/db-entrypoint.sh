#!/bin/sh
set -eu

if [ "${POSTGRES_PASSWORD:-}" = "justchat" ]; then
  echo "Refusing the default POSTGRES_PASSWORD. Set a unique value in .env." >&2
  exit 1
fi

exec docker-entrypoint.sh postgres
