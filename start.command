#!/bin/bash
# Баклажан KZ: двойной клик в Finder — поднимает бэкенд рекомендаций (:8000) и сайт (:3000).
# Всё недостающее ставится внутрь папки проекта: backend/.venv (Python) и .node (Node.js, если его нет).
set -e
cd "$(dirname "$0")"

echo "== Python-бэкенд =="
if [ ! -x backend/.venv/bin/python ]; then
  python3 -m venv backend/.venv
fi
backend/.venv/bin/pip install -q -r backend/requirements.txt

echo "== Node.js =="
node_ok() { command -v node >/dev/null && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ]; }
if ! node_ok; then
  export PATH="$PWD/.node/bin:$PATH"
  if ! node_ok; then
    ARCH=$([ "$(uname -m)" = "arm64" ] && echo arm64 || echo x64)
    BASE=https://nodejs.org/dist/latest-v22.x
    FILE=$(curl -fsSL "$BASE/SHASUMS256.txt" | awk -v a="darwin-$ARCH.tar.gz" '$2 ~ a"$" {print $2}')
    echo "Node.js не найден — скачиваю $FILE в .node/"
    mkdir -p .node && curl -fsSL "$BASE/$FILE" | tar -xz -C .node --strip-components 1
  fi
fi
echo "node $(node -v)"
[ -d node_modules/next ] || npm install

echo "== Запуск =="
backend/.venv/bin/uvicorn app:app --app-dir backend --port 8000 &
API_PID=$!
trap 'kill $API_PID 2>/dev/null' EXIT

( until curl -s localhost:3000 >/dev/null; do sleep 1; done; open http://localhost:3000/healthy ) &
echo "Сайт: http://localhost:3000   API: http://localhost:8000/docs   (остановить — Ctrl+C)"
npm run dev
