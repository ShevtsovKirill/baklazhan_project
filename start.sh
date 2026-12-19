#!/usr/bin/env bash
# Запуск финальной версии на macOS / Linux: бэкенд :4000 + фронтенд :3000
set -e
cd "$(dirname "$0")"
(cd backend && [ -d node_modules ] || npm install; [ -f .env ] || cp .env.example .env; npm run db:migrate && npm run db:seed)
(cd backend && npm start) &
API_PID=$!
trap "kill $API_PID" EXIT
cd frontend && ([ -d node_modules/next ] || npm install) && npm run dev
