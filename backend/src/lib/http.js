import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** Ошибка с HTTP-кодом. Обработчик ошибок превращает её в ответ { error: { code, message } } */
export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const notFound = (what = "Ресурс") => new HttpError(404, "NOT_FOUND", `${what} не найден`);

/**
 * Проверяет данные по zod-схеме. Неверные данные → 400 с перечнем полей.
 * Лишние поля отбрасываются (схемы строгие), так что «подсунуть» price или status нельзя.
 */
export function parse(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));
    throw new HttpError(400, "VALIDATION_ERROR", "Проверьте введённые данные", details);
  }
  return result.data;
}

/** Криптографически стойкий случайный токен */
export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");

/** SHA-256 — в базе храним только хэши токенов, а не сами токены */
export const sha256 = (value) => createHash("sha256").update(value).digest("hex");

/** Сравнение строк за постоянное время (защита от timing-атак) */
export function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}
