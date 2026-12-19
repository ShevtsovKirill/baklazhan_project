import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { browser, createApp, loginAsAdmin, pool, request, setupDatabase, validCustomer } from "./helpers.js";

// Функциональные тесты всех эндпоинтов API на тестовой базе PostgreSQL.
// Запуск: npm test

const app = createApp();
const api = () => request(app);
const ADULT_BIRTHDAY = { day: 1, month: 1, year: 1990 };

before(setupDatabase);
after(() => pool.end());

describe("Служебное", () => {
  test("GET /api/health — сервер и база отвечают", async () => {
    const res = await api().get("/api/health").expect(200);
    assert.equal(res.body.database, "ok");
  });

  test("неизвестный адрес — 404 в едином формате", async () => {
    const res = await api().get("/api/nope").expect(404);
    assert.equal(res.body.error.code, "NOT_FOUND");
  });
});

describe("Каталог (READ)", () => {
  test("GET /api/modes — 3 режима с категориями", async () => {
    const res = await api().get("/api/modes").expect(200);
    assert.deepEqual(res.body.modes.map((m) => m.id), ["healthy", "junk", "adult"]);
    assert.ok(res.body.modes[0].categories.length > 5);
  });

  test("GET /api/products — без подтверждения возраста товаров 21+ нет", async () => {
    const res = await api().get("/api/products").expect(200);
    assert.equal(res.body.count, 96); // 71 полезных + 25 вредных
    assert.ok(res.body.products.every((p) => p.mode !== "adult"));
  });

  test("фильтры: категория, поиск, цена, сортировка", async () => {
    const res = await api().get("/api/products?mode=healthy&category=fruits&maxPrice=900&sort=price-asc").expect(200);
    const prices = res.body.products.map((p) => p.price);
    assert.ok(prices.length > 0);
    assert.ok(prices.every((price) => price <= 900));
    assert.deepEqual(prices, [...prices].sort((a, b) => a - b));

    const search = await api().get("/api/products?search=банан").expect(200);
    assert.equal(search.body.products[0].name, "Бананы Эквадор");
  });

  test("GET /api/products/:id — один товар, несуществующий — 404", async () => {
    const res = await api().get("/api/products/11").expect(200);
    assert.equal(res.body.product.price, 690);
    await api().get("/api/products/99999").expect(404);
  });

  test("неверные параметры — 400 с описанием поля", async () => {
    const res = await api().get("/api/products?sort=hack").expect(400);
    assert.equal(res.body.error.details[0].field, "sort");
  });
});

describe("Проверка возраста", () => {
  test("младше 21 — 403, несуществующая дата — 400", async () => {
    const year = new Date().getFullYear() - 18;
    await api().post("/api/age/verify").send({ day: 1, month: 1, year }).expect(403);
    await api().post("/api/age/verify").send({ day: 31, month: 2, year: 1990 }).expect(400);
  });

  test("после подтверждения доступны товары 21+", async () => {
    const agent = browser(app);
    await agent.get("/api/products?mode=adult").expect(403);
    const res = await agent.post("/api/age/verify").send(ADULT_BIRTHDAY).expect(200);
    assert.match(res.headers["set-cookie"][0], /bk_age=.*HttpOnly/);
    const adult = await agent.get("/api/products?mode=adult").expect(200);
    assert.equal(adult.body.count, 34);
    assert.equal((await agent.get("/api/age/status")).body.verified, true);
    await agent.delete("/api/age").expect(200);
    await agent.get("/api/products?mode=adult").expect(403);
  });
});

describe("Заказы покупателя (CREATE / READ / UPDATE)", () => {
  let order;
  let token;

  test("POST /api/orders — сумму считает сервер, доставка 799 ₸ до 8000 ₸", async () => {
    const res = await api()
      .post("/api/orders")
      .send({ items: [{ productId: 11, quantity: 2 }, { productId: 17, quantity: 1 }], customer: validCustomer })
      .expect(201);
    order = res.body.order;
    token = res.body.accessToken;
    assert.equal(order.subtotal, 690 * 2 + 210);
    assert.equal(order.delivery, 799);
    assert.equal(order.total, 690 * 2 + 210 + 799);
    assert.equal(order.customer.phone, "+77771234567"); // телефон нормализован
    assert.equal(order.status, "new");
    assert.equal(order.items.length, 2);
  });

  test("от 8000 ₸ доставка бесплатная", async () => {
    const res = await api()
      .post("/api/orders")
      .send({ items: [{ productId: 11, quantity: 12 }], customer: validCustomer })
      .expect(201);
    assert.equal(res.body.order.subtotal, 8280);
    assert.equal(res.body.order.delivery, 0);
  });

  test("GET /api/orders/:id — только с токеном доступа", async () => {
    await api().get(`/api/orders/${order.id}`).expect(401);
    await api().get(`/api/orders/${order.id}`).set("X-Order-Token", "wrong").expect(404);
    const res = await api().get(`/api/orders/${order.id}`).set("X-Order-Token", token).expect(200);
    assert.equal(res.body.order.total, order.total);
  });

  test("PATCH /api/orders/:id/cancel — покупатель отменяет новый заказ", async () => {
    const res = await api().patch(`/api/orders/${order.id}/cancel`).set("X-Order-Token", token).expect(200);
    assert.equal(res.body.order.status, "cancelled");
    await api().patch(`/api/orders/${order.id}/cancel`).set("X-Order-Token", token).expect(409);
  });

  test("товары 21+ без подтверждения возраста не заказать", async () => {
    const res = await api()
      .post("/api/orders")
      .send({ items: [{ productId: 101, quantity: 1 }], customer: validCustomer })
      .expect(403);
    assert.equal(res.body.error.code, "AGE_VERIFICATION_REQUIRED");

    const agent = browser(app);
    await agent.post("/api/age/verify").send(ADULT_BIRTHDAY).expect(200);
    const ok = await agent
      .post("/api/orders")
      .send({ items: [{ productId: 101, quantity: 1 }], customer: validCustomer })
      .expect(201);
    assert.equal(ok.body.order.hasAgeRestricted, true);
  });

  test("телефон принимается в разных форматах (Lab 7, P4)", async () => {
    for (const phone of ["+7 777 123 45 67", "8 (777) 123-45-67", "777 123 45 67", "77771234567"]) {
      const res = await api()
        .post("/api/orders")
        .send({ items: [{ productId: 4, quantity: 1 }], customer: { ...validCustomer, phone } })
        .expect(201);
      assert.equal(res.body.order.customer.phone, "+77771234567", phone);
    }
    await api()
      .post("/api/orders")
      .send({ items: [{ productId: 4, quantity: 1 }], customer: { ...validCustomer, phone: "123 45 67" } })
      .expect(400);
  });

  test("ошибки ввода: пустая корзина, плохой телефон, несуществующий товар", async () => {
    await api().post("/api/orders").send({ items: [], customer: validCustomer }).expect(400);
    const phone = await api()
      .post("/api/orders")
      .send({ items: [{ productId: 11, quantity: 1 }], customer: { ...validCustomer, phone: "123" } })
      .expect(400);
    assert.equal(phone.body.error.details[0].field, "customer.phone");
    await api()
      .post("/api/orders")
      .send({ items: [{ productId: 99999, quantity: 1 }], customer: validCustomer })
      .expect(422);
  });
});

describe("Отзывы", () => {
  test("POST /api/feedback и GET /api/feedback/stats", async () => {
    await api().post("/api/feedback").send({ rating: 5, message: "Быстро привезли, всё свежее!" }).expect(201);
    await api().post("/api/feedback").send({ rating: 3, message: "Неудобный поиск", page: "/healthy" }).expect(201);
    await api().post("/api/feedback").send({ rating: 7, message: "Слишком хорошо" }).expect(400);
    const stats = await api().get("/api/feedback/stats").expect(200);
    assert.equal(stats.body.count, 2);
    assert.equal(stats.body.average, 4);
    assert.equal(stats.body.distribution[5], 1);
  });
});

describe("Вход администратора", () => {
  test("неверный пароль — 401, верный — cookie сессии и CSRF-токен", async () => {
    await api().post("/api/auth/login").send({ username: "admin", password: "wrong-password" }).expect(401);
    await api().post("/api/auth/login").send({ username: "ghost", password: "wrong-password" }).expect(401);
    const { agent, csrfToken } = await loginAsAdmin(app);
    assert.ok(csrfToken.length >= 40);
    const me = await agent.get("/api/auth/me").expect(200);
    assert.equal(me.body.user.username, "admin");
  });

  test("logout удаляет сессию", async () => {
    const { agent, csrfToken } = await loginAsAdmin(app);
    await agent.post("/api/auth/logout").set("X-CSRF-Token", csrfToken).expect(200);
    await agent.get("/api/auth/me").expect(401);
  });
});

describe("Админка: CRUD товаров", () => {
  const newProduct = {
    categorySlug: "fruits",
    name: "Хурма королёк",
    emoji: "🟠",
    tileColor: "#ffe9cf",
    price: 1290,
    oldPrice: 1490,
    unit: "кг",
    rating: 4.6,
    country: "Узбекистан",
  };

  test("без входа — 401", async () => {
    await api().get("/api/admin/products").expect(401);
  });

  test("CREATE → READ → UPDATE → DELETE", async () => {
    const { agent, csrfToken } = await loginAsAdmin(app);

    // CREATE
    const created = await agent.post("/api/admin/products").set("X-CSRF-Token", csrfToken).send(newProduct).expect(201);
    const id = created.body.product.id;
    assert.equal(created.body.product.name, "Хурма королёк");

    // READ — товар появился в публичном каталоге
    const pub = await api().get(`/api/products/${id}`).expect(200);
    assert.equal(pub.body.product.price, 1290);

    // UPDATE — новая цена и снятие с продажи
    const updated = await agent
      .put(`/api/admin/products/${id}`)
      .set("X-CSRF-Token", csrfToken)
      .send({ ...newProduct, price: 990, isActive: false })
      .expect(200);
    assert.equal(updated.body.product.price, 990);
    await api().get(`/api/products/${id}`).expect(404); // неактивный товар скрыт

    // DELETE
    await agent.delete(`/api/admin/products/${id}`).set("X-CSRF-Token", csrfToken).expect(204);
    await agent.get(`/api/admin/products/${id}`).expect(404);
  });

  test("без CSRF-токена изменения запрещены", async () => {
    const { agent } = await loginAsAdmin(app);
    const res = await agent.post("/api/admin/products").send(newProduct).expect(403);
    assert.equal(res.body.error.code, "CSRF_TOKEN_INVALID");
  });

  test("проверка данных: старая цена меньше новой — 400", async () => {
    const { agent, csrfToken } = await loginAsAdmin(app);
    await agent
      .post("/api/admin/products")
      .set("X-CSRF-Token", csrfToken)
      .send({ ...newProduct, oldPrice: 100 })
      .expect(400);
  });
});

describe("Админка: заказы и отзывы", () => {
  test("список заказов, смена статуса, удаление", async () => {
    const { agent, csrfToken } = await loginAsAdmin(app);
    const created = await api()
      .post("/api/orders")
      .send({ items: [{ productId: 1, quantity: 3 }], customer: validCustomer })
      .expect(201);
    const id = created.body.order.id;

    const list = await agent.get("/api/admin/orders?status=new").expect(200);
    assert.ok(list.body.orders.some((o) => o.id === id));

    const patched = await agent
      .patch(`/api/admin/orders/${id}`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "delivering" })
      .expect(200);
    assert.equal(patched.body.order.status, "delivering");

    // подтверждённый заказ покупатель уже не отменит
    await api().patch(`/api/orders/${id}/cancel`).set("X-Order-Token", created.body.accessToken).expect(409);

    await agent.delete(`/api/admin/orders/${id}`).set("X-CSRF-Token", csrfToken).expect(204);
    await agent.get(`/api/admin/orders/${id}`).expect(404);
  });

  test("отзывы: список, статус, удаление; сводка", async () => {
    const { agent, csrfToken } = await loginAsAdmin(app);
    const list = await agent.get("/api/admin/feedback").expect(200);
    const id = list.body.feedback[0].id;
    await agent.patch(`/api/admin/feedback/${id}`).set("X-CSRF-Token", csrfToken).send({ status: "read" }).expect(200);
    await agent.delete(`/api/admin/feedback/${id}`).set("X-CSRF-Token", csrfToken).expect(204);
    const stats = await agent.get("/api/admin/stats").expect(200);
    assert.ok(stats.body.products >= 130);
  });
});
