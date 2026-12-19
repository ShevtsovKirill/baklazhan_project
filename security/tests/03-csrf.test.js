import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { EVIL_ORIGIN, FRONTEND_ORIGIN, createClient, evidence, loginAsAdmin } from "./_client.js";

// Cross-Site Request Forgery — чужой сайт заставляет браузер вошедшего администратора
// отправить запрос (например, удалить товар). Браузер сам приложил бы cookie сессии.
// Защита (три слоя):
//   1) cookie сессии SameSite=Strict — браузер не отправит её с чужого сайта;
//   2) проверка заголовка Origin у POST/PUT/PATCH/DELETE;
//   3) CSRF-токен в заголовке X-CSRF-Token, который чужой сайт не может узнать.
//   + принимается только application/json — HTML-форма злоумышленника не пройдёт.

const product = { categorySlug: "fruits", name: "CSRF-тест", price: 100, unit: "кг", country: "Казахстан" };

describe("Cross-Site Request Forgery (CSRF)", () => {
  test("cookie сессии выставлена с SameSite=Strict", async () => {
    const res = await createClient().post(
      "/api/auth/login",
      { username: process.env.ADMIN_USERNAME ?? "admin", password: process.env.ADMIN_PASSWORD ?? "Baklazhan-Admin-2026" },
    );
    const cookie = res.cookies.find((c) => c.startsWith("bk_session="));
    assert.match(cookie, /SameSite=Strict/i);
  });

  test("с cookie, но без CSRF-токена — 403 (удалить товар нельзя)", async () => {
    const { client } = await loginAsAdmin();
    const res = await client.delete("/api/admin/products/1", { headers: { Origin: FRONTEND_ORIGIN } });
    evidence("DELETE /api/admin/products/1 без X-CSRF-Token", res);
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, "CSRF_TOKEN_INVALID");
    const still = await createClient().get("/api/products/1");
    assert.equal(still.status, 200, "товар не удалён");
  });

  test("с чужим/угаданным CSRF-токеном — 403", async () => {
    const { client } = await loginAsAdmin();
    const res = await client.post("/api/admin/products", product, { headers: { "X-CSRF-Token": "guess123" } });
    evidence("X-CSRF-Token=guess123", res);
    assert.equal(res.status, 403);
  });

  test("запрос с Origin чужого сайта — 403, даже с верным токеном", async () => {
    const { client, csrfToken } = await loginAsAdmin();
    const res = await client.post("/api/admin/products", product, {
      headers: { "X-CSRF-Token": csrfToken, Origin: EVIL_ORIGIN },
    });
    evidence(`Origin: ${EVIL_ORIGIN}`, res);
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, "FORBIDDEN_ORIGIN");
  });

  test("HTML-форма с чужого сайта (application/x-www-form-urlencoded) — 415", async () => {
    const { client } = await loginAsAdmin();
    const res = await client.request("POST", "/api/orders", {
      raw: "items=1&customer=x",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
    evidence("POST form-urlencoded", res);
    assert.equal(res.status, 415);
  });

  test("CORS: чужой сайт не может читать ответы API", async () => {
    const res = await createClient().request("OPTIONS", "/api/admin/products", {
      headers: { Origin: EVIL_ORIGIN, "Access-Control-Request-Method": "POST" },
    });
    const allowed = res.headers.get("access-control-allow-origin");
    console.log(`   ↳ preflight с ${EVIL_ORIGIN}: Access-Control-Allow-Origin = ${allowed ?? "(нет)"}`);
    assert.ok(allowed !== "*" && allowed !== EVIL_ORIGIN);
  });

  test("контроль: с верным токеном и своего сайта — работает", async () => {
    const { client, csrfToken } = await loginAsAdmin();
    const created = await client.post("/api/admin/products", product, {
      headers: { "X-CSRF-Token": csrfToken, Origin: FRONTEND_ORIGIN },
    });
    evidence("свой Origin + верный токен", created);
    assert.equal(created.status, 201);
    await client.delete(`/api/admin/products/${created.body.product.id}`, { headers: { "X-CSRF-Token": csrfToken } });
  });
});
