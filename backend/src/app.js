import cookieParser from "cookie-parser";
import express from "express";
import { config as defaultConfig } from "./config.js";
import { query } from "./db/pool.js";
import { errorHandler, notFoundHandler } from "./middleware/errors.js";
import { corsPolicy, limiter, originCheck, requireJson, securityHeaders } from "./middleware/security.js";
import { accountRouter } from "./routes/account.js";
import { adminRouter } from "./routes/admin.js";
import { ageRouter } from "./routes/age.js";
import { authRouter } from "./routes/auth.js";
import { catalogRouter } from "./routes/catalog.js";
import { feedbackRouter } from "./routes/feedback.js";
import { ordersRouter } from "./routes/orders.js";

/**
 * Собирает Express-приложение. Путь запроса:
 *   заголовки безопасности → CORS → лимит запросов → проверка Origin → JSON → cookie → маршрут → ошибки
 */
export function createApp(config = defaultConfig) {
  const app = express();
  const { security } = config;

  app.disable("x-powered-by"); // не сообщаем, что сервер на Express
  app.set("trust proxy", config.trustProxy); // реальный IP клиента, если перед сервером стоит прокси Next.js

  app.use(securityHeaders());
  app.use(corsPolicy(config.allowedOrigins));
  app.use("/api", limiter(security.rateLimits.global));
  app.use(originCheck(config.allowedOrigins));
  app.use(requireJson);
  app.use(express.json({ limit: security.bodyLimit, strict: true }));
  app.use(cookieParser(config.cookieSecret));

  // ответы API не кэшируются (там бывают персональные данные)
  app.use("/api", (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  app.get("/api/health", async (_req, res) => {
    await query("SELECT 1");
    res.json({ status: "ok", database: "ok", time: new Date().toISOString() });
  });

  const writes = limiter(security.rateLimits.writes);
  const onlyWrites = (req, res, next) => (req.method === "GET" ? next() : writes(req, res, next));

  app.use("/api", catalogRouter);
  app.use("/api/age", limiter(security.rateLimits.writes), ageRouter);
  app.use("/api/orders", onlyWrites, ordersRouter);
  app.use("/api/feedback", onlyWrites, feedbackRouter);
  // перебор паролей: считаются только НЕУДАЧНЫЕ попытки входа
  app.use(
    "/api/auth/login",
    limiter(security.rateLimits.login, "TOO_MANY_LOGIN_ATTEMPTS", { skipSuccessfulRequests: true }),
  );
  app.use("/api/auth", authRouter);
  app.use(
    "/api/account/login",
    limiter(security.rateLimits.login, "TOO_MANY_LOGIN_ATTEMPTS", { skipSuccessfulRequests: true }),
  );
  app.use("/api/account/register", writes);
  app.use("/api/account", accountRouter);
  app.use("/api/admin", adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
