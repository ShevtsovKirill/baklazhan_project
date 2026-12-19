import bcrypt from "bcryptjs";
import { Router } from "express";
import { config } from "../config.js";
import { query } from "../db/pool.js";
import { HttpError, parse, randomToken, sha256 } from "../lib/http.js";
import { login } from "../lib/schemas.js";
import { SESSION_COOKIE, loadSession, requireAdmin, requireCsrf, sessionCookieOptions } from "../middleware/auth.js";

// Вход администратора.
//   POST /api/auth/login   { username, password } → cookie сессии + csrfToken
//   GET  /api/auth/me      — кто вошёл (и csrfToken для фронтенда)
//   POST /api/auth/logout  — выйти (сессия удаляется из базы)

export const authRouter = Router();

// хэш-заглушка: если пользователя нет, всё равно тратим время на bcrypt,
// чтобы по скорости ответа нельзя было понять, существует ли логин
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", 10);

const WRONG_CREDENTIALS = new HttpError(401, "INVALID_CREDENTIALS", "Неверный логин или пароль");

authRouter.post("/login", async (req, res) => {
  const { username, password } = parse(login, req.body);
  const { security } = config;

  const { rows } = await query(
    "SELECT id, username, password_hash, failed_attempts, locked_until FROM admin_users WHERE username = $1",
    [username],
  );
  const user = rows[0];

  // аккаунт временно заблокирован после серии неверных паролей
  if (user?.locked_until && user.locked_until > new Date()) {
    const minutes = Math.ceil((user.locked_until - Date.now()) / 60000);
    throw new HttpError(423, "ACCOUNT_LOCKED", `Слишком много неудачных попыток. Попробуйте через ${minutes} мин.`);
  }

  const isValid = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);

  if (!user || !isValid) {
    if (user) {
      const failures = user.failed_attempts + 1;
      const lock = failures >= security.maxLoginFailures;
      await query(
        `UPDATE admin_users SET failed_attempts = $2,
           locked_until = CASE WHEN $3 THEN now() + ($4 || ' milliseconds')::interval ELSE NULL END
         WHERE id = $1`,
        [user.id, lock ? 0 : failures, lock, String(security.lockoutMs)],
      );
    }
    throw WRONG_CREDENTIALS;
  }

  await query("UPDATE admin_users SET failed_attempts = 0, locked_until = NULL WHERE id = $1", [user.id]);

  // новая сессия: случайный токен в httpOnly-cookie, в базе — только хэш
  const token = randomToken();
  const csrfToken = randomToken();
  await query(
    `INSERT INTO sessions (token_hash, user_id, csrf_token, expires_at)
     VALUES ($1, $2, $3, now() + ($4 || ' milliseconds')::interval)`,
    [sha256(token), user.id, csrfToken, String(security.sessionTtlMs)],
  );
  // заодно чистим просроченные сессии
  await query("DELETE FROM sessions WHERE expires_at < now()");

  res.cookie(SESSION_COOKIE, token, sessionCookieOptions());
  res.json({ user: { id: user.id, username: user.username }, csrfToken });
});

authRouter.get("/me", async (req, res) => {
  const session = await loadSession(req);
  if (!session) throw new HttpError(401, "UNAUTHORIZED", "Не выполнен вход");
  res.json(session);
});

authRouter.post("/logout", requireAdmin, requireCsrf, async (req, res) => {
  await query("DELETE FROM sessions WHERE token_hash = $1", [sha256(req.cookies[SESSION_COOKIE])]);
  res.clearCookie(SESSION_COOKIE, { ...sessionCookieOptions(), maxAge: undefined });
  res.json({ ok: true });
});
