#!/bin/sh
set -eu

INTERNAL_DB_NAME="${INTERNAL_DB_NAME:-skillshub}"
INTERNAL_DB_USER="${INTERNAL_DB_USER:-skillshub}"
INTERNAL_DB_PASSWORD="${INTERNAL_DB_PASSWORD:-skillshub123}"
INTERNAL_DB_PORT="${INTERNAL_DB_PORT:-5432}"
INTERNAL_REDIS_PORT="${INTERNAL_REDIS_PORT:-6379}"
PGDATA="${PGDATA:-/data/postgres}"
REDIS_DATA_DIR="${REDIS_DATA_DIR:-/data/redis}"

uses_internal_database() {
  [ -z "${DATABASE_URL:-}" ] && return 0
  echo "$DATABASE_URL" | grep -Eq '@(localhost|127\.0\.0\.1)(:|/)'
}

uses_internal_redis() {
  [ -z "${REDIS_URL:-}" ] && return 0
  echo "$REDIS_URL" | grep -Eq 'redis://(localhost|127\.0\.0\.1)(:|/)'
}

wait_for_postgres() {
  until pg_isready -h 127.0.0.1 -p "$INTERNAL_DB_PORT" -U postgres >/dev/null 2>&1; do
    sleep 1
  done
}

start_internal_postgres() {
  mkdir -p "$PGDATA"
  chown -R postgres:postgres "$PGDATA"

  if [ ! -s "$PGDATA/PG_VERSION" ]; then
    echo "> Initializing internal PostgreSQL data directory"
    gosu postgres initdb -D "$PGDATA" >/dev/null
  fi

  echo "> Starting internal PostgreSQL"
  gosu postgres pg_ctl -D "$PGDATA" -o "-c listen_addresses='127.0.0.1' -p $INTERNAL_DB_PORT" -w start >/dev/null
  wait_for_postgres

  if ! psql -h 127.0.0.1 -p "$INTERNAL_DB_PORT" -U postgres -tAc "SELECT 1 FROM pg_roles WHERE rolname='${INTERNAL_DB_USER}'" | grep -q 1; then
    psql -h 127.0.0.1 -p "$INTERNAL_DB_PORT" -U postgres -v ON_ERROR_STOP=1 \
      -c "CREATE USER \"${INTERNAL_DB_USER}\" WITH PASSWORD '${INTERNAL_DB_PASSWORD}';"
  fi

  if ! psql -h 127.0.0.1 -p "$INTERNAL_DB_PORT" -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname='${INTERNAL_DB_NAME}'" | grep -q 1; then
    psql -h 127.0.0.1 -p "$INTERNAL_DB_PORT" -U postgres -v ON_ERROR_STOP=1 \
      -c "CREATE DATABASE \"${INTERNAL_DB_NAME}\" OWNER \"${INTERNAL_DB_USER}\";"
  fi

  psql -h 127.0.0.1 -p "$INTERNAL_DB_PORT" -U postgres -d "$INTERNAL_DB_NAME" -v ON_ERROR_STOP=1 \
    -c "CREATE EXTENSION IF NOT EXISTS vector;" >/dev/null

  export DATABASE_URL="postgresql://${INTERNAL_DB_USER}:${INTERNAL_DB_PASSWORD}@127.0.0.1:${INTERNAL_DB_PORT}/${INTERNAL_DB_NAME}"
}

start_internal_redis() {
  mkdir -p "$REDIS_DATA_DIR"
  chown -R redis:redis "$REDIS_DATA_DIR"

  echo "> Starting internal Redis"
  gosu redis redis-server \
    --bind 127.0.0.1 \
    --port "$INTERNAL_REDIS_PORT" \
    --dir "$REDIS_DATA_DIR" \
    --appendonly yes \
    --daemonize yes

  export REDIS_URL="redis://127.0.0.1:${INTERNAL_REDIS_PORT}"
}

if uses_internal_database; then
  start_internal_postgres
else
  echo "> Using external PostgreSQL from DATABASE_URL"
fi

if uses_internal_redis; then
  start_internal_redis
else
  echo "> Using external Redis from REDIS_URL"
fi

if [ "${RUN_DB_MIGRATIONS:-true}" = "true" ]; then
  echo "> Running Prisma migrations and seed"
  pnpm exec prisma db push --accept-data-loss
  pnpm exec prisma db seed
fi

exec "$@"
