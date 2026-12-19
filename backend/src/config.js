import "dotenv/config";

// Все настройки сервера в одном месте. Значения берутся из .env (см. .env.example).

const env = process.env;
const isProduction = env.NODE_ENV === "production";

function required(name, fallback) {
  const value = env[name] ?? fallback;
  if (value === undefined || value === "") throw new Error(`Не задана переменная окружения ${name}`);
  return value;
}

export const config = {
  port: Number(env.PORT ?? 4000),
  isProduction,
  databaseUrl: required("DATABASE_URL", "postgres://baklazhan:baklazhan@localhost:5432/baklazhan"),
  /** Список разрешённых адресов фронтенда через запятую */
  // на Render адрес сайта известен заранее: RENDER_EXTERNAL_URL
  allowedOrigins: required("FRONTEND_ORIGIN", env.RENDER_EXTERNAL_URL ?? "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  /** Каким прокси доверять при определении IP клиента (лимиты запросов). Express: «loopback, uniquelocal» */
  trustProxy: env.TRUST_PROXY ?? "loopback",
  cookieSecret: required("COOKIE_SECRET", isProduction ? undefined : "dev-only-cookie-secret-change-me-please"),

  // --- правила магазина (совпадают с src/config/shop.ts фронтенда) ---
  shop: {
    minAge: 21,
    freeDeliveryThreshold: 8000,
    deliveryPrice: 799,
    maxItemsPerOrder: 50,
    maxQuantityPerItem: 50,
  },

  // --- безопасность ---
  security: {
    sessionTtlMs: 2 * 60 * 60 * 1000, // сессия администратора — 2 часа
    customerSessionTtlMs: 7 * 24 * 60 * 60 * 1000, // сессия покупателя — 7 дней
    ageCookieTtlMs: 30 * 24 * 60 * 60 * 1000, // подтверждение возраста — 30 дней
    bcryptRounds: 12,
    maxLoginFailures: 5, // после 5 неверных паролей аккаунт блокируется…
    lockoutMs: 15 * 60 * 1000, // …на 15 минут
    bodyLimit: "10kb",
    rateLimits: {
      // [количество запросов, окно в мс]
      global: [Number(env.RATE_LIMIT_GLOBAL ?? 300), 60 * 1000],
      login: [Number(env.RATE_LIMIT_LOGIN ?? 10), 15 * 60 * 1000], // 10 неудачных входов за 15 мин
      writes: [Number(env.RATE_LIMIT_WRITES ?? 20), 60 * 1000],
    },
  },
};
