import { config } from "../config.js";
import { query } from "../db/pool.js";
import { HttpError, safeEqual, sha256 } from "../lib/http.js";

// Авторизация администратора и CSRF-токен.

export const SESSION_COOKIE = "bk_session";

export function sessionCookieOptions() {
  return {
    httpOnly: true, // JavaScript страницы не может прочитать cookie → XSS не украдёт сессию
    sameSite: "strict", // браузер не отправит cookie с чужого сайта → защита от CSRF
    secure: config.isProduction, // в продакшене — только по HTTPS
    maxAge: config.security.sessionTtlMs,
    path: "/api",
  };
}

/** Находит сессию по cookie. Возвращает { user, csrfToken } или null */
export async function loadSession(req) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token || typeof token !== "string" || token.length > 100) return null;

  const { rows } = await query(
    `SELECT s.csrf_token, u.id, u.username
       FROM sessions s JOIN admin_users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256(token)],
  );
  if (rows.length === 0) return null;
  return { user: { id: rows[0].id, username: rows[0].username }, csrfToken: rows[0].csrf_token };
}

/** Пускает дальше только вошедшего администратора (иначе 401) */
export async function requireAdmin(req, _res, next) {
  const session = await loadSession(req);
  if (!session) return next(new HttpError(401, "UNAUTHORIZED", "Нужно войти как администратор"));
  req.session = session;
  next();
}

/**
 * CSRF-токен: для изменяющих запросов админки фронтенд присылает заголовок X-CSRF-Token,
 * который он получил при входе. Чужой сайт этот токен узнать не может.
 */
export function requireCsrf(req, _res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  if (!req.session || !safeEqual(req.get("x-csrf-token"), req.session.csrfToken)) {
    return next(new HttpError(403, "CSRF_TOKEN_INVALID", "Неверный CSRF-токен"));
  }
  next();
}
