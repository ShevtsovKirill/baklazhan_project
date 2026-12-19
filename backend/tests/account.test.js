import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { browser, createApp, loginAsAdmin, pool, request, setupDatabase, validCustomer } from "./helpers.js";

// Аккаунты покупателей — вторая роль после администратора:
// регистрация, вход, выход, «Мои заказы», права доступа и блокировка администратором.

const app = createApp();
const api = () => request(app);

before(setupDatabase);
after(() => pool.end());

const AIGERIM = { name: "Айгерим", email: "Aigerim@Example.kz", phone: "8 777 123 45 67", password: "Baklazhan2026" };
const order = { items: [{ productId: 1, quantity: 2 }], customer: validCustomer };

/** Регистрирует покупателя и возвращает агента с cookie и CSRF-токен */
async function register(data) {
  const agent = browser(app);
  const res = await agent.post("/api/account/register").send(data).expect(201);
  return { agent, csrfToken: res.body.csrfToken, customer: res.body.customer };
}

describe("Регистрация", () => {
  test("новый покупатель: 201, e-mail в нижнем регистре, телефон в едином формате, сразу вошёл", async () => {
    const { agent, customer, csrfToken } = await register(AIGERIM);
    assert.equal(customer.email, "aigerim@example.kz");
    assert.equal(customer.phone, "+77771234567");
    assert.ok(csrfToken.length >= 40);
    assert.equal(customer.password_hash, undefined, "хэш пароля не уходит клиенту");
    const me = await agent.get("/api/account/me").expect(200);
    assert.equal(me.body.customer.name, "Айгерим");
  });

  test("тот же e-mail ещё раз — 409 EMAIL_TAKEN", async () => {
    const res = await api().post("/api/account/register").send({ ...AIGERIM, email: "aigerim@example.kz" }).expect(409);
    assert.equal(res.body.error.code, "EMAIL_TAKEN");
  });

  test("проверка ввода: короткий пароль, пароль без цифр, плохой e-mail, HTML в имени", async () => {
    const cases = [
      [{ ...AIGERIM, email: "a1@example.kz", password: "short1" }, "password"],
      [{ ...AIGERIM, email: "a2@example.kz", password: "onlyletters" }, "password"],
      [{ ...AIGERIM, email: "not-an-email" }, "email"],
      [{ ...AIGERIM, email: "a3@example.kz", name: "<b>Айгерим</b>" }, "name"],
    ];
    for (const [body, field] of cases) {
      const res = await api().post("/api/account/register").send(body).expect(400);
      assert.ok(res.body.error.details.some((d) => d.field === field), `ошибка у поля ${field}`);
    }
  });

  test("лишние поля (например роль) отклоняются — стать администратором нельзя", async () => {
    await api()
      .post("/api/account/register")
      .send({ ...AIGERIM, email: "hacker@example.kz", role: "admin" })
      .expect(400);
  });
});

describe("Вход и выход", () => {
  test("неверный пароль и несуществующий e-mail — одинаковый ответ 401", async () => {
    const wrong = await api().post("/api/account/login").send({ email: AIGERIM.email, password: "Wrong-pass-1" });
    const ghost = await api().post("/api/account/login").send({ email: "ghost@example.kz", password: "Wrong-pass-1" });
    assert.equal(wrong.status, 401);
    assert.deepEqual(wrong.body, ghost.body);
  });

  test("верный пароль — cookie HttpOnly; SameSite=Strict и CSRF-токен", async () => {
    const res = await api().post("/api/account/login").send({ email: AIGERIM.email, password: AIGERIM.password }).expect(200);
    const cookie = res.headers["set-cookie"].find((c) => c.startsWith("bk_customer="));
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Strict/);
    assert.ok(res.body.csrfToken);
  });

  test("выход без CSRF-токена запрещён, с токеном — сессия удалена", async () => {
    const agent = browser(app);
    const login = await agent.post("/api/account/login").send({ email: AIGERIM.email, password: AIGERIM.password }).expect(200);
    await agent.post("/api/account/logout").expect(403);
    await agent.post("/api/account/logout").set("X-CSRF-Token", login.body.csrfToken).expect(200);
    await agent.get("/api/account/me").expect(401);
  });

  test("5 неверных паролей подряд — аккаунт временно заблокирован (423)", async () => {
    const { customer } = await register({ ...AIGERIM, email: "brute@example.kz" });
    for (let i = 0; i < 5; i += 1) {
      await api().post("/api/account/login").send({ email: customer.email, password: "Wrong-pass-1" }).expect(401);
    }
    const res = await api().post("/api/account/login").send({ email: customer.email, password: AIGERIM.password });
    assert.equal(res.status, 423);
  });
});

describe("Профиль", () => {
  test("PATCH /api/account/me меняет имя и телефон, без CSRF — 403", async () => {
    const { agent, csrfToken } = await register({ ...AIGERIM, email: "profile@example.kz" });
    await agent.patch("/api/account/me").send({ name: "Айгерим К." }).expect(403);
    const res = await agent
      .patch("/api/account/me")
      .set("X-CSRF-Token", csrfToken)
      .send({ name: "Айгерим К.", phone: "+7 701 000 00 01" })
      .expect(200);
    assert.equal(res.body.customer.name, "Айгерим К.");
    assert.equal(res.body.customer.phone, "+77010000001");
  });
});

describe("Мои заказы", () => {
  test("заказ вошедшего покупателя попадает в «Мои заказы», гостевой — нет", async () => {
    const { agent } = await register({ ...AIGERIM, email: "orders@example.kz" });
    const created = await agent.post("/api/orders").send(order).expect(201);
    await api().post("/api/orders").send(order).expect(201); // гость

    const res = await agent.get("/api/account/orders").expect(200);
    assert.equal(res.body.count, 1);
    assert.equal(res.body.orders[0].id, created.body.order.id);
    assert.equal(res.body.orders[0].items.length, 1);
    assert.equal(res.body.orders[0].subtotal, created.body.order.subtotal);
  });

  test("без входа — 401", async () => {
    await api().get("/api/account/orders").expect(401);
  });

  test("отмена своего нового заказа; повторная — 409; чужой заказ — 404", async () => {
    const owner = await register({ ...AIGERIM, email: "owner@example.kz" });
    const stranger = await register({ ...AIGERIM, email: "stranger@example.kz" });
    const { body } = await owner.agent.post("/api/orders").send(order).expect(201);
    const path = `/api/account/orders/${body.order.id}/cancel`;

    await stranger.agent.patch(path).set("X-CSRF-Token", stranger.csrfToken).expect(404);
    await owner.agent.patch(path).expect(403); // без CSRF
    const res = await owner.agent.patch(path).set("X-CSRF-Token", owner.csrfToken).expect(200);
    assert.equal(res.body.order.status, "cancelled");
    await owner.agent.patch(path).set("X-CSRF-Token", owner.csrfToken).expect(409);
  });
});

describe("Разделение ролей", () => {
  test("покупатель не попадает в админку", async () => {
    const { agent } = await register({ ...AIGERIM, email: "noadmin@example.kz" });
    await agent.get("/api/admin/products").expect(401);
    await agent.get("/api/admin/customers").expect(401);
  });

  test("администратор видит покупателей и их заказы; блокировка выкидывает из аккаунта", async () => {
    const victim = await register({ ...AIGERIM, email: "blocked@example.kz" });
    await victim.agent.post("/api/orders").send(order).expect(201);

    const { agent, csrfToken } = await loginAsAdmin(app);
    const list = await agent.get("/api/admin/customers").expect(200);
    const row = list.body.customers.find((c) => c.email === "blocked@example.kz");
    assert.equal(row.ordersCount, 1);
    assert.equal(row.isActive, true);

    await agent.patch(`/api/admin/customers/${row.id}`).send({ isActive: false }).expect(403); // без CSRF
    await agent.patch(`/api/admin/customers/${row.id}`).set("X-CSRF-Token", csrfToken).send({ isActive: false }).expect(200);

    await victim.agent.get("/api/account/me").expect(401);
    const login = await api().post("/api/account/login").send({ email: "blocked@example.kz", password: AIGERIM.password });
    assert.equal(login.status, 403);
    assert.equal(login.body.error.code, "ACCOUNT_DISABLED");

    await agent.patch("/api/admin/customers/999999").set("X-CSRF-Token", csrfToken).send({ isActive: true }).expect(404);
  });
});

describe("Обработка ошибок", () => {
  test("битый JSON — 400 в едином формате, без стека и путей", async () => {
    const res = await api()
      .post("/api/account/login")
      .set("Content-Type", "application/json")
      .send('{"email": "a@b.kz", "password":')
      .expect(400);
    assert.ok(res.body.error.code);
    assert.ok(!JSON.stringify(res.body).includes("node_modules"));
  });
});
