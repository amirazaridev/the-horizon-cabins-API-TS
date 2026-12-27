#!/bin/sh
set -eu

echo "[entrypoint] Applying database migrations..."
./node_modules/.bin/prisma migrate deploy

echo "[entrypoint] Starting API on port ${PORT:-3001}..."
exec node dist/server.js
