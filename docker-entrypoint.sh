#!/bin/sh
set -e

mkdir -p /app/data /app/data/backups

if [ ! -f /app/data/sorveteria.db ]; then
  echo "[entrypoint] Initializing SQLite database at /app/data/sorveteria.db..."
  npx prisma db push --skip-generate
  npx tsx prisma/seed.ts
else
  echo "[entrypoint] Existing SQLite database found. Syncing schema..."
  npx prisma db push --skip-generate --accept-data-loss
fi

echo "[entrypoint] Starting Next.js server..."
exec npm run start
