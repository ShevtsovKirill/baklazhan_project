# Всё приложение в одном контейнере: сайт (Next.js), REST API (Express) и сервис рекомендаций (FastAPI).
# Снаружи открыт только сайт; он пересылает /api/* на API и /api/reco/* на рекомендации внутри контейнера.
# База данных — отдельно (PostgreSQL, переменная DATABASE_URL).

# ---------- 1. сборка сайта ----------
FROM node:22-bookworm-slim AS web
WORKDIR /app/frontend
# адреса внутренних сервисов попадают в правила пересылки во время сборки
ENV API_URL=http://127.0.0.1:4000 \
    RECO_URL=http://127.0.0.1:8000 \
    NEXT_TELEMETRY_DISABLED=1
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---------- 2. готовый образ ----------
FROM node:22-bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    BAKLAZHAN_DB=/tmp/recommendations.db

COPY recommendations/requirements.txt recommendations/requirements.txt
RUN python3 -m venv /opt/reco && /opt/reco/bin/pip install --no-cache-dir -r recommendations/requirements.txt

COPY backend/package.json backend/package-lock.json backend/
RUN cd backend && npm ci --omit=dev --no-audit --no-fund
COPY backend/ backend/
COPY recommendations/ recommendations/
COPY --from=web /app/frontend frontend/
COPY deploy/start.sh deploy/start.sh

RUN useradd --create-home --uid 10001 shop && chown -R shop /app
USER shop

EXPOSE 3000
CMD ["sh", "deploy/start.sh"]
