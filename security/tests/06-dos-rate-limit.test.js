import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createClient, customer, evidence } from "./_client.js";

// DoS / DDoS — завалить сервер запросами или «тяжёлыми» данными, чтобы он перестал отвечать.
// Настоящую DDoS-атаку на ноутбуке не воспроизвести (и не нужно) — проверяем меры, которые
// ограничивают ущерб от одного источника:
//   • лимит частоты (express-rate-limit): 300 запросов/мин на IP, 20 заказов/отзывов в минуту;
//   • размер тела запроса ≤ 10 КБ, длина строк и массивов ограничена схемой;
//   • statement_timeout 5 с в PostgreSQL, пул ≤ 10 соединений, таймауты HTTP-сервера.
// От распределённой атаки защищает уровень выше (Cloudflare/хостинг) — см. отчёт.

const api = createClient();

describe("DoS: тяжёлые запросы", () => {
  test("тело больше 10 КБ отклоняется (413)", async () => {
    const res = await api.post("/api/feedback", { rating: 5, message: "А".repeat(50_000) }, { noRetry: true });
    evidence("POST 100 КБ", res);
    assert.equal(res.status, 413);
  });

  test("1000 позиций в заказе отклоняются (413 или 400)", async () => {
    const items = Array.from({ length: 1000 }, (_, i) => ({ productId: i + 1, quantity: 1 }));
    const res = await api.post("/api/orders", { items, customer }, { noRetry: true });
    evidence("1000 позиций", res);
    assert.ok([400, 413].includes(res.status));
  });

  test("огромное количество товара — 400", async () => {
    const res = await api.post("/api/orders", { items: [{ productId: 1, quantity: 1e9 }], customer });
    assert.equal(res.status, 400);
  });

  test("поисковый запрос длиннее 60 символов — 400", async () => {
    const res = await api.get(`/api/products?search=${"%25".repeat(5000)}`);
    evidence("search из 5000 символов %", res);
    assert.equal(res.status, 400);
  });
});

describe("DoS / спам: лимит частоты", () => {
  test("после 20 отзывов за минуту с одного IP — 429 с Retry-After", async () => {
    const statuses = [];
    let limited;
    for (let i = 0; i < 30; i++) {
      const res = await api.post("/api/feedback", { rating: 5, message: `спам ${i}` }, { noRetry: true });
      statuses.push(res.status);
      if (res.status === 429) {
        limited = res;
        break;
      }
    }
    console.log(`   ↳ ответы: ${statuses.join(" ")}`);
    assert.ok(limited, "лимит сработал");
    assert.equal(limited.body.error.code, "TOO_MANY_REQUESTS");
    assert.ok(Number(limited.headers.get("retry-after")) > 0);
    console.log(`   ↳ Retry-After: ${limited.headers.get("retry-after")} с, RateLimit: ${limited.headers.get("ratelimit")}`);
  });

  test("при этом каталог продолжает работать (лимит только на запись)", async () => {
    const res = await api.get("/api/products?mode=healthy", { noRetry: true });
    assert.equal(res.status, 200);
  });

  test("50 параллельных запросов каталога обрабатываются без ошибок", async () => {
    const started = performance.now();
    const results = await Promise.all(
      Array.from({ length: 50 }, () => api.get("/api/products?search=а", { noRetry: true })),
    );
    const ms = Math.round(performance.now() - started);
    const ok = results.filter((r) => r.status === 200).length;
    console.log(`   ↳ 50 параллельных запросов: ${ok} × 200 за ${ms} мс`);
    assert.equal(ok, 50);
  });
});
