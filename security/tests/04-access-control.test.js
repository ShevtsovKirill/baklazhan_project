import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createClient, customer, evidence, loginAsAdmin, placeOrder } from "./_client.js";

// Broken Authentication & Access Control — доступ к чужим данным и функциям без прав.
// Защита: админка только с сессией из базы; заказ — только с его токеном (IDOR);
// товары 21+ — только с подписанной сервером cookie; сервер сам считает цены
// и не принимает лишние поля (mass assignment).

const api = createClient();

describe("Аутентификация", () => {
  test("админка без входа — 401", async () => {
    for (const path of ["/api/admin/products", "/api/admin/orders", "/api/admin/feedback", "/api/admin/stats"]) {
      const res = await api.get(path);
      assert.equal(res.status, 401, path);
    }
    console.log("   ↳ 4 адреса админки без cookie: HTTP 401");
  });

  test("поддельная cookie сессии — 401", async () => {
    const res = await api.get("/api/admin/orders", { headers: { Cookie: "bk_session=forged-token-123" } });
    evidence("Cookie: bk_session=forged", res);
    assert.equal(res.status, 401);
  });

  test("после выхода старая cookie не работает (сессия удалена на сервере)", async () => {
    const { client, csrfToken } = await loginAsAdmin({ fresh: true });
    const stolen = client.jar.get("bk_session");
    await client.post("/api/auth/logout", undefined, { headers: { "X-CSRF-Token": csrfToken } });
    const res = await api.get("/api/admin/orders", { headers: { Cookie: `bk_session=${stolen}` } });
    evidence("cookie после logout", res);
    assert.equal(res.status, 401);
  });

  test("одинаковый ответ для неверного логина и неверного пароля", async () => {
    const wrongUser = await api.post("/api/auth/login", { username: "no-such-user", password: "x" });
    const wrongPass = await api.post("/api/auth/login", { username: "admin", password: "x" });
    assert.equal(wrongUser.status, 401);
    assert.deepEqual(wrongUser.body, wrongPass.body, "по ответу нельзя узнать, существует ли логин");
  });

  test("ответ на вход не содержит пароль или хэш", async () => {
    const { client } = await loginAsAdmin();
    const me = await client.get("/api/auth/me");
    assert.ok(!/password|hash|\$2[aby]\$/i.test(JSON.stringify(me.body)));
  });
});

describe("Контроль доступа", () => {
  test("IDOR: чужой заказ нельзя открыть, зная его id", async () => {
    const victim = await placeOrder();
    const attacker = await placeOrder();
    const res = await api.get(`/api/orders/${victim.order.id}`, { headers: { "X-Order-Token": attacker.accessToken } });
    evidence("GET чужого заказа со своим токеном", res);
    assert.equal(res.status, 404);
    const noToken = await api.get(`/api/orders/${victim.order.id}`);
    assert.equal(noToken.status, 401);
    const own = await api.get(`/api/orders/${victim.order.id}`, { headers: { "X-Order-Token": victim.accessToken } });
    assert.equal(own.status, 200, "контроль: владелец видит свой заказ");
  });

  test("IDOR: чужой заказ нельзя отменить", async () => {
    const victim = await placeOrder();
    const res = await api.patch(`/api/orders/${victim.order.id}/cancel`, undefined, {
      headers: { "X-Order-Token": "a".repeat(43) },
    });
    evidence("PATCH cancel чужого заказа", res);
    assert.equal(res.status, 404);
  });

  test("номера заказов нельзя перебрать: id — UUID", async () => {
    const { order } = await placeOrder();
    assert.match(order.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  test("товары 21+ без подтверждения возраста — 403", async () => {
    const res = await api.get("/api/products?mode=adult");
    evidence("GET /api/products?mode=adult", res);
    assert.equal(res.status, 403);
    const list = await api.get("/api/products");
    assert.ok(list.body.products.every((p) => p.mode !== "adult"));
  });

  test("подделанная cookie возраста (без подписи сервера) не работает", async () => {
    for (const cookie of ["bk_age=21+", "bk_age=s%3A21%2B.fakesignature", "bk_age=true"]) {
      const res = await api.get("/api/products?mode=adult", { headers: { Cookie: cookie } });
      assert.equal(res.status, 403, cookie);
    }
    console.log("   ↳ 3 поддельные cookie bk_age: HTTP 403");
  });

  test("обход проверки возраста через localStorage больше не даёт купить алкоголь", async () => {
    // в первой версии сайта достаточно было localStorage.setItem('baklazhan:age-verified','true');
    // теперь заказ проверяет сервер
    const res = await api.post("/api/orders", { items: [{ productId: 101, quantity: 1 }], customer });
    evidence("заказ пива без cookie возраста", res);
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, "AGE_VERIFICATION_REQUIRED");
  });

  test("несовершеннолетний не получит подтверждение возраста", async () => {
    const year = new Date().getFullYear() - 17;
    const res = await api.post("/api/age/verify", { day: 1, month: 1, year });
    evidence("verify: 17 лет", res);
    assert.equal(res.status, 403);
    assert.equal(res.cookies.length, 0, "cookie не выдана");
  });
});

describe("Подмена данных (business logic)", () => {
  test("цена из запроса игнорируется — сумму считает сервер", async () => {
    const res = await api.post("/api/orders", {
      items: [{ productId: 11, quantity: 1, price: 1 }],
      customer,
    });
    evidence("items[].price = 1", res);
    assert.equal(res.status, 400, "лишнее поле price отклонено (strict-схема)");
  });

  test("mass assignment: нельзя задать статус, сумму или скидку при создании заказа", async () => {
    const res = await api.post("/api/orders", {
      items: [{ productId: 11, quantity: 1 }],
      customer,
      status: "completed",
      total: 1,
    });
    evidence("status=completed, total=1", res);
    assert.equal(res.status, 400);
  });

  test("отрицательное и нулевое количество — 400", async () => {
    for (const quantity of [-5, 0, 1.5]) {
      const res = await api.post("/api/orders", { items: [{ productId: 11, quantity }], customer });
      assert.equal(res.status, 400, `quantity=${quantity}`);
    }
  });

  test("доставка считается сервером: 1 банан = 690 + 799 ₸", async () => {
    const { order } = await placeOrder([{ productId: 11, quantity: 1 }]);
    assert.equal(order.total, 690 + 799);
  });
});

describe("Админ не может обойти правила базы", () => {
  test("отрицательная цена — 400", async () => {
    const { client, csrfToken } = await loginAsAdmin();
    const res = await client.post(
      "/api/admin/products",
      { categorySlug: "fruits", name: "Тест", price: -100, unit: "кг", country: "Казахстан" },
      { headers: { "X-CSRF-Token": csrfToken } },
    );
    assert.equal(res.status, 400);
  });
});
