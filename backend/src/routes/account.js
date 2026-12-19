import bcrypt from "bcryptjs";
import { Router } from "express";
import { config } from "../config.js";
import { query } from "../db/pool.js";
import { HttpError, parse, randomToken, sha256 } from "../lib/http.js";
import { customerLogin, customerProfile, customerRegister, uuidParam } from "../lib/schemas.js";
import {
  CUSTOMER_COOKIE,
  customerCookieOptions,
  loadCustomerSession,
  requireCustomer,
  requireCustomerCsrf,
} from "../middleware/customer.js";
import { cancelOrderOfCustomer, listOrdersOfCustomer } from "../services/orders.js";

// Аккаунт покупателя.
//   POST  /api/account/register          { name, email, phone?, password } → 201, вход выполнен
//   POST  /api/account/login             { email, password }
//   GET   /api/account/me                — кто вошёл (и csrfToken)
//   PATCH /api/account/me                { name, phone } — изменить свои данные
//   POST  /api/account/logout            — выйти (сессия удаляется из базы)
//   GET   /api/account/orders            — мои заказы
//   PATCH /api/account/orders/:id/cancel — отменить свой новый заказ

export const accountRouter = Router();

// хэш-заглушка: по времени ответа нельзя понять, есть ли такой e-mail
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", 10);
const WRONG_CREDENTIALS = new HttpError(401, "INVALID_CREDENTIALS", "Неверный e-mail или пароль");

const publicCustomer = ({ id, email, name, phone }) => ({ id, email, name, phone });

/** Создаёт сессию: случайный токен в httpOnly-cookie, в базе только его хэш */
async function startSession(res, customerId) {
  const token = randomToken();
  const csrfToken = randomToken();
  await query(
    `INSERT INTO customer_sessions (token_hash, customer_id, csrf_token, expires_at)
     VALUES ($1, $2, $3, now() + ($4 || ' milliseconds')::interval)`,
    [sha256(token), customerId, csrfToken, String(config.security.customerSessionTtlMs)],
  );
  await query("DELETE FROM customer_sessions WHERE expires_at < now()");
  res.cookie(CUSTOMER_COOKIE, token, customerCookieOptions());
  return csrfToken;
}

accountRouter.post("/register", async (req, res) => {
  const data = parse(customerRegister, req.body);
  const hash = await bcrypt.hash(data.password, config.security.bcryptRounds);

  const { rows } = await query(
    `INSERT INTO customers (email, name, phone, password_hash) VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO NOTHING
     RETURNING id, email, name, phone`,
    [data.email, data.name, data.phone ?? null, hash],
  );
  if (!rows[0]) {
    throw new HttpError(409, "EMAIL_TAKEN", "Этот e-mail уже зарегистрирован — войдите", [
      { field: "email", message: "Этот e-mail уже зарегистрирован" },
    ]);
  }

  const csrfToken = await startSession(res, rows[0].id);
  res.status(201).json({ customer: publicCustomer(rows[0]), csrfToken });
});

accountRouter.post("/login", async (req, res) => {
  const { email, password } = parse(customerLogin, req.body);
  const { security } = config;

  const { rows } = await query(
    `SELECT id, email, name, phone, password_hash, is_active, failed_attempts, locked_until
       FROM customers WHERE email = $1`,
    [email],
  );
  const customer = rows[0];

  if (customer?.locked_until && customer.locked_until > new Date()) {
    const minutes = Math.ceil((customer.locked_until - Date.now()) / 60000);
    throw new HttpError(423, "ACCOUNT_LOCKED", `Слишком много неудачных попыток. Попробуйте через ${minutes} мин.`);
  }

  const isValid = await bcrypt.compare(password, customer?.password_hash ?? DUMMY_HASH);
  if (!customer || !isValid) {
    if (customer) {
      const failures = customer.failed_attempts + 1;
      const lock = failures >= security.maxLoginFailures;
      await query(
        `UPDATE customers SET failed_attempts = $2,
           locked_until = CASE WHEN $3 THEN now() + ($4 || ' milliseconds')::interval ELSE NULL END
         WHERE id = $1`,
        [customer.id, lock ? 0 : failures, lock, String(security.lockoutMs)],
      );
    }
    throw WRONG_CREDENTIALS;
  }
  if (!customer.is_active) {
    throw new HttpError(403, "ACCOUNT_DISABLED", "Аккаунт заблокирован. Напишите в поддержку магазина");
  }

  await query("UPDATE customers SET failed_attempts = 0, locked_until = NULL WHERE id = $1", [customer.id]);
  const csrfToken = await startSession(res, customer.id);
  res.json({ customer: publicCustomer(customer), csrfToken });
});

accountRouter.get("/me", async (req, res) => {
  const session = await loadCustomerSession(req);
  if (!session) throw new HttpError(401, "UNAUTHORIZED", "Не выполнен вход");
  res.json(session);
});

accountRouter.patch("/me", requireCustomer, requireCustomerCsrf, async (req, res) => {
  const { name, phone } = parse(customerProfile, req.body);
  const { rows } = await query(
    "UPDATE customers SET name = $2, phone = $3 WHERE id = $1 RETURNING id, email, name, phone",
    [req.customerSession.customer.id, name, phone || null],
  );
  res.json({ customer: publicCustomer(rows[0]) });
});

accountRouter.post("/logout", requireCustomer, requireCustomerCsrf, async (req, res) => {
  await query("DELETE FROM customer_sessions WHERE token_hash = $1", [sha256(req.cookies[CUSTOMER_COOKIE])]);
  res.clearCookie(CUSTOMER_COOKIE, { ...customerCookieOptions(), maxAge: undefined });
  res.json({ ok: true });
});

accountRouter.get("/orders", requireCustomer, async (req, res) => {
  const orders = await listOrdersOfCustomer(req.customerSession.customer.id);
  res.json({ orders, count: orders.length });
});

accountRouter.patch("/orders/:id/cancel", requireCustomer, requireCustomerCsrf, async (req, res) => {
  const { id } = parse(uuidParam, req.params);
  res.json({ order: await cancelOrderOfCustomer(id, req.customerSession.customer.id) });
});
