import { config } from "../config.js";
import { query } from "../db/pool.js";
import { HttpError, safeEqual, sha256 } from "../lib/http.js";

// Авторизация покупателя. Устроена так же, как у администратора (middleware/auth.js),
// но с отдельной cookie и отдельной таблицей сессий: роли не смешиваются.

export const CUSTOMER_COOKIE = "bk_customer";

export function customerCookieOptions() {
  return {
    httpOnly: true, // JavaScript страницы не может прочитать cookie
    sameSite: "strict", // браузер не отправит cookie с чужого сайта
    secure: config.isProduction,
    maxAge: config.security.customerSessionTtlMs,
    path: "/api",
  };
}

/** Находит сессию покупателя по cookie. Возвращает { customer, csrfToken } или null */
export async function loadCustomerSession(req) {
  const token = req.cookies?.[CUSTOMER_COOKIE];
  if (!token || typeof token !== "string" || token.length > 100) return null;

  const { rows } = await query(
    `SELECT s.csrf_token, c.id, c.email, c.name, c.phone
       FROM customer_sessions s JOIN customers c ON c.id = s.customer_id
      WHERE s.token_hash = $1 AND s.expires_at > now() AND c.is_active`,
    [sha256(token)],
  );
  if (rows.length === 0) return null;
  const { csrf_token: csrfToken, ...customer } = rows[0];
  return { customer, csrfToken };
}

/** Пускает дальше только вошедшего покупателя (иначе 401) */
export async function requireCustomer(req, _res, next) {
  const session = await loadCustomerSession(req);
  if (!session) return next(new HttpError(401, "UNAUTHORIZED", "Войдите в аккаунт"));
  req.customerSession = session;
  next();
}

/** CSRF-токен для изменяющих запросов покупателя (заголовок X-CSRF-Token) */
export function requireCustomerCsrf(req, _res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  if (!req.customerSession || !safeEqual(req.get("x-csrf-token"), req.customerSession.csrfToken)) {
    return next(new HttpError(403, "CSRF_TOKEN_INVALID", "Неверный CSRF-токен"));
  }
  next();
}
