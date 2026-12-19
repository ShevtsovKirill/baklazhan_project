import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { ADMIN, createClient, evidence } from "./_client.js";

// SQL Injection — попытка «встроить» свой SQL-код в запрос к базе через параметры.
// Защита: все запросы параметризованные ($1, $2…), сортировка — из белого списка,
// id и slug проверяются zod-схемой до обращения к базе.

const api = createClient();

describe("SQL Injection", () => {
  test("классика ' OR 1=1 -- в поиске ищется как обычный текст", async () => {
    const res = await api.get(`/api/products?search=${encodeURIComponent("' OR 1=1 --")}`);
    evidence("search=' OR 1=1 --", res);
    assert.equal(res.status, 200);
    assert.equal(res.body.count, 0, "инъекция вернула бы ВСЕ товары");
  });

  test("UNION SELECT для кражи хэшей паролей не срабатывает", async () => {
    const payload = "x' UNION SELECT password_hash FROM admin_users--"; // ≤ 60 символов, иначе 400 раньше базы
    const res = await api.get(`/api/products?search=${encodeURIComponent(payload)}`);
    evidence("search=…UNION SELECT…admin_users", res);
    assert.equal(res.status, 200);
    assert.equal(res.body.count, 0);
    assert.ok(!JSON.stringify(res.body).includes("$2"), "в ответе нет bcrypt-хэшей");
  });

  test("time-based инъекция pg_sleep не задерживает ответ", async () => {
    const res = await api.get(`/api/products?search=${encodeURIComponent("'; SELECT pg_sleep(5); --")}`);
    evidence("search='; SELECT pg_sleep(5); --", res);
    assert.equal(res.status, 200);
    assert.ok(res.ms < 2000, `ответ за ${Math.round(res.ms)} мс — pg_sleep не выполнился`);
  });

  test("подстановка в числовой id отклоняется валидацией (400)", async () => {
    const res = await api.get(`/api/products/${encodeURIComponent("1 OR 1=1")}`);
    evidence("GET /api/products/1 OR 1=1", res);
    assert.equal(res.status, 400);
  });

  test("подстановка в ORDER BY (sort) отклоняется белым списком (400)", async () => {
    const res = await api.get(`/api/products?sort=${encodeURIComponent("price; DROP TABLE products --")}`);
    evidence("sort=price; DROP TABLE products --", res);
    assert.equal(res.status, 400);
    const after = await api.get("/api/products?mode=healthy");
    assert.ok(after.body.count > 0, "таблица products на месте");
  });

  test("подстановка в категорию отклоняется (400)", async () => {
    const res = await api.get(`/api/products?category=${encodeURIComponent("fruits' OR '1'='1")}`);
    evidence("category=fruits' OR '1'='1", res);
    assert.equal(res.status, 400);
  });

  test("обход входа admin'-- не работает", async () => {
    const res = await api.post("/api/auth/login", { username: `${ADMIN.username}'--`, password: "anything" });
    evidence("login username=admin'--", res);
    assert.equal(res.status, 401);
  });

  test("ошибки базы не раскрываются в ответе", async () => {
    const res = await api.get(`/api/orders/${encodeURIComponent("' OR '1'='1")}`, {
      headers: { "X-Order-Token": "x" },
    });
    evidence("GET /api/orders/' OR '1'='1", res);
    assert.equal(res.status, 400);
    assert.ok(!/syntax|postgres|pg_|SELECT/i.test(JSON.stringify(res.body)), "нет текста SQL-ошибок");
  });
});
