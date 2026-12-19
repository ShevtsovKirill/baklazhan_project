import { HttpError } from "../lib/http.js";

// Единый формат ошибок: { error: { code, message, details? } }.
// Наружу никогда не уходят стек, текст SQL или внутренние сообщения библиотек.

export function notFoundHandler(req, _res, next) {
  next(new HttpError(404, "NOT_FOUND", `Нет такого адреса: ${req.method} ${req.path}`));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(error, req, res, _next) {
  // битый JSON или слишком большое тело
  if (error.type === "entity.parse.failed") error = new HttpError(400, "INVALID_JSON", "Тело запроса — не JSON");
  if (error.type === "entity.too.large") error = new HttpError(413, "PAYLOAD_TOO_LARGE", "Слишком большой запрос");

  // нарушение ограничений базы (CHECK, FOREIGN KEY)
  if (error.code === "23503") error = new HttpError(409, "CONFLICT", "Связанная запись не найдена или используется");
  if (error.code === "23514" || error.code === "22P02")
    error = new HttpError(400, "VALIDATION_ERROR", "Данные не прошли проверку базы");

  if (error instanceof HttpError) {
    return res.status(error.status).json({
      error: { code: error.code, message: error.message, ...(error.details && { details: error.details }) },
    });
  }

  // неожиданная ошибка: подробности — только в лог сервера
  console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, error);
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Внутренняя ошибка сервера" } });
}
