import cors from "cors";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { HttpError } from "../lib/http.js";

// Общие защитные middleware: заголовки, CORS, проверка Origin, ограничение частоты запросов.

/** Защитные HTTP-заголовки (CSP, X-Content-Type-Options, X-Frame-Options, HSTS…) */
export function securityHeaders() {
  return helmet({
    // API отдаёт только JSON — запрещаем вообще любые скрипты, фреймы и т.п.
    contentSecurityPolicy: {
      useDefaults: false,
      directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    },
    crossOriginResourcePolicy: { policy: "same-site" },
  });
}

/** CORS: читать ответы API из браузера можно только со своего фронтенда */
export function corsPolicy(allowedOrigins) {
  return cors({
    origin(origin, callback) {
      // запросы без Origin (curl, сервер Next.js, тесты) — не из браузера, CORS к ним не относится
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "X-CSRF-Token", "X-Order-Token"],
    maxAge: 600,
  });
}

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Защита от CSRF, уровень 1: изменяющие запросы с чужого сайта отклоняются.
 * Браузер всегда добавляет заголовок Origin к POST/PUT/PATCH/DELETE — подделать его
 * со страницы злоумышленника нельзя.
 * Уровень 2 — SameSite cookie, уровень 3 — CSRF-токен в админке (см. middleware/auth.js).
 */
export function originCheck(allowedOrigins) {
  return (req, _res, next) => {
    if (!UNSAFE_METHODS.has(req.method)) return next();
    const origin = req.get("origin");
    if (origin && !allowedOrigins.includes(origin)) {
      return next(new HttpError(403, "FORBIDDEN_ORIGIN", "Запрос с чужого сайта отклонён"));
    }
    next();
  };
}

/** Тело запроса только JSON — form-запросы с чужих страниц (классический CSRF) не принимаются */
export function requireJson(req, _res, next) {
  const hasBody = Number(req.headers["content-length"] ?? 0) > 0 || req.headers["transfer-encoding"];
  if (UNSAFE_METHODS.has(req.method) && hasBody && !req.is("application/json")) {
    return next(new HttpError(415, "UNSUPPORTED_MEDIA_TYPE", "Ожидается Content-Type: application/json"));
  }
  next();
}

/** Ограничение частоты запросов с одного IP (защита от DoS и перебора) */
export function limiter([limit, windowMs], code = "TOO_MANY_REQUESTS", options = {}) {
  return rateLimit({
    windowMs,
    limit,
    ...options,
    standardHeaders: "draft-8", // заголовок RateLimit: сколько осталось
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new HttpError(429, code, "Слишком много запросов. Попробуйте немного позже.")),
  });
}
