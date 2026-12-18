// Общий помощник для тестов: адреса стенда, HTTP-клиент с cookie (как браузер),
// автоматическое ожидание при 429 (чтобы лимиты одного теста не ломали другие).

import { existsSync, readFileSync } from "node:fs";

// --- .env без сторонних библиотек ---
const envFile = new URL("../.env", import.meta.url);
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2];
  }
}

export const API_URL = process.env.API_URL ?? "http://localhost:4000";
export const WEB_URL = process.env.WEB_URL ?? "http://localhost:3000";
export const ADMIN = {
  username: process.env.ADMIN_USERNAME ?? "admin",
  password: process.env.ADMIN_PASSWORD ?? "Baklazhan-Admin-2026",
};
export const FRONTEND_ORIGIN = new URL(WEB_URL).origin;
export const EVIL_ORIGIN = "http://evil.example";

// --- Правило проекта: тестируем только свой локальный стенд ---
for (const url of [API_URL, WEB_URL]) {
  const host = new URL(url).hostname;
  if (!["localhost", "127.0.0.1", "::1"].includes(host) && process.env.ALLOW_REMOTE !== "1") {
    console.error(`⛔ ${url} — не локальный адрес. Тесты запускаются только на своём стенде.`);
    process.exit(1);
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Клиент, который хранит cookie между запросами — как вкладка браузера.
 * request(method, path, { json, headers, raw, noRetry }) → { status, headers, body, ms }
 */
export function createClient(baseUrl = API_URL) {
  const jar = new Map();

  async function request(method, path, options = {}) {
    const headers = { ...options.headers };
    if (options.json !== undefined) headers["Content-Type"] ??= "application/json";
    if (jar.size && !headers.Cookie) headers.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");

    const started = performance.now();
    const response = await fetch(baseUrl + path, {
      method,
      headers,
      body: options.raw ?? (options.json !== undefined ? JSON.stringify(options.json) : undefined),
      redirect: "manual",
    });
    const ms = performance.now() - started;

    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(";");
      const [name, ...value] = pair.split("=");
      if (value.join("=") === "" || /Expires=Thu, 01 Jan 1970/i.test(cookie)) jar.delete(name);
      else jar.set(name, value.join("="));
    }

    // лимит частоты сработал не там, где мы его проверяем, — ждём и повторяем
    if (response.status === 429 && !options.noRetry) {
      const wait = Number(response.headers.get("retry-after") ?? 60);
      console.log(`   … 429, ждём ${wait} с (лимит частоты из предыдущих тестов)`);
      await sleep(wait * 1000 + 500);
      return request(method, path, options);
    }

    const text = await response.text();
    let body = text;
    try {
      body = JSON.parse(text);
    } catch {
      /* не JSON */
    }
    return { status: response.status, headers: response.headers, body, ms, cookies: response.headers.getSetCookie() };
  }

  return {
    jar,
    request,
    get: (path, options) => request("GET", path, options),
    post: (path, json, options) => request("POST", path, { ...options, json }),
    put: (path, json, options) => request("PUT", path, { ...options, json }),
    patch: (path, json, options) => request("PATCH", path, { ...options, json }),
    delete: (path, options) => request("DELETE", path, options),
  };
}

let sharedSession = null;

/** Вход администратором (одна сессия на файл тестов): клиент с cookie + CSRF-токен */
export async function loginAsAdmin({ fresh = false } = {}) {
  if (sharedSession && !fresh) return sharedSession;
  const session = await login();
  if (!fresh) sharedSession = session;
  return session;
}

async function login() {
  const client = createClient();
  const res = await client.post("/api/auth/login", ADMIN, { headers: { Origin: FRONTEND_ORIGIN } });
  if (res.status !== 200) throw new Error(`Не удалось войти как ${ADMIN.username}: ${res.status} ${JSON.stringify(res.body)}`);
  return { client, csrfToken: res.body.csrfToken };
}

export const customer = { name: "Тестовый покупатель", phone: "+77770000000", address: "Алматы, ул. Тестовая, 1" };

/** Создаёт обычный заказ и возвращает { order, accessToken } */
export async function placeOrder(items = [{ productId: 1, quantity: 1 }]) {
  const res = await createClient().post("/api/orders", { items, customer });
  if (res.status !== 201) throw new Error(`Заказ не создан: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

/** Строка для отчёта: что отправили → что получили */
export function evidence(label, res) {
  const code = res.body?.error?.code ? ` ${res.body.error.code}` : "";
  console.log(`   ↳ ${label}: HTTP ${res.status}${code} (${Math.round(res.ms)} мс)`);
}
