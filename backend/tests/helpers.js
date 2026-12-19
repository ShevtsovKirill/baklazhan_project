// Общая подготовка тестов: отдельная тестовая база, свежая схема и каталог.
// По умолчанию — postgres://baklazhan:baklazhan@localhost:5432/baklazhan_test
// (создать: CREATE DATABASE baklazhan_test OWNER baklazhan;)

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://baklazhan:baklazhan@localhost:5432/baklazhan_test";
process.env.COOKIE_SECRET = "test-cookie-secret-test-cookie-secret";
process.env.FRONTEND_ORIGIN = "http://localhost:3000";
process.env.RATE_LIMIT_GLOBAL ??= "10000";
process.env.RATE_LIMIT_WRITES ??= "10000";
process.env.RATE_LIMIT_LOGIN ??= "10000";

const { default: request } = await import("supertest");
const { createApp } = await import("../src/app.js");
const { migrate } = await import("../src/db/migrate.js");
const { seedAdmin, seedCatalog } = await import("../src/db/seed.js");
const { pool } = await import("../src/db/pool.js");

export const ADMIN = { username: "admin", password: "Test-Admin-Password-1" };

export async function setupDatabase() {
  await migrate({ reset: true });
  await seedCatalog();
  await seedAdmin(ADMIN.username, ADMIN.password);
}

export { createApp, pool, request };

/** Агент supertest, который хранит cookie между запросами (как браузер) */
export function browser(app) {
  return request.agent(app);
}

/** Вход администратором: возвращает агента с cookie и CSRF-токен */
export async function loginAsAdmin(app) {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").send(ADMIN).expect(200);
  return { agent, csrfToken: res.body.csrfToken };
}

export const validCustomer = { name: "Айгерим", phone: "+7 777 123 45 67", address: "Алматы, ул. Абая, 10, кв. 5" };
