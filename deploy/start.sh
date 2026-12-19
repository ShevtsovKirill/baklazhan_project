#!/bin/sh
# Запуск в контейнере: миграции → API → рекомендации → сайт.
set -e

# 1. таблицы и начальные данные (повторный запуск безопасен)
cd /app/backend
node src/db/migrate.js
node src/db/seed.js

# 2. REST API — только внутри контейнера
PORT=4000 node src/server.js &

# 3. сервис рекомендаций — только внутри контейнера
/opt/reco/bin/uvicorn app:app --app-dir /app/recommendations --host 127.0.0.1 --port 8000 &

# 4. сайт — наружу, на порт платформы (Render передаёт PORT)
cd /app/frontend
exec node_modules/.bin/next start -H 0.0.0.0 -p "${PORT:-3000}"
