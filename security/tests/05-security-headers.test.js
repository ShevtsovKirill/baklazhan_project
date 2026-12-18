import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { WEB_URL, createClient } from "./_client.js";

// Защитные HTTP-заголовки и утечки информации.

const api = createClient();

describe("Заголовки API (helmet)", () => {
  test("защитные заголовки на месте, X-Powered-By скрыт", async () => {
    const res = await api.get("/api/products?mode=healthy");
    const h = (name) => res.headers.get(name);
    console.log(`   ↳ CSP: ${h("content-security-policy")}`);
    console.log(`   ↳ X-Frame-Options: ${h("x-frame-options")}, nosniff: ${h("x-content-type-options")}`);
    assert.match(h("content-security-policy"), /default-src 'none'/);
    assert.equal(h("x-content-type-options"), "nosniff");
    assert.ok(h("x-frame-options"));
    assert.ok(h("strict-transport-security"));
    assert.equal(h("x-powered-by"), null, "сервер не сообщает, что он на Express");
    assert.equal(h("cache-control"), "no-store", "персональные ответы не кэшируются");
  });

  test("ошибка сервера не раскрывает стек и пути к файлам", async () => {
    const res = await api.request("POST", "/api/feedback", {
      raw: "{ broken json",
      headers: { "Content-Type": "application/json" },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "INVALID_JSON");
    assert.ok(!/at |node_modules|\.js:\d+/.test(JSON.stringify(res.body)));
  });
});

describe("Заголовки сайта (Next.js)", () => {
  test("CSP, X-Frame-Options, nosniff, Referrer-Policy; X-Powered-By скрыт", async () => {
    const res = await fetch(`${WEB_URL}/healthy`);
    const h = (name) => res.headers.get(name);
    assert.ok(h("content-security-policy"));
    assert.equal(h("x-frame-options"), "DENY", "защита от clickjacking");
    assert.equal(h("x-content-type-options"), "nosniff");
    assert.ok(h("referrer-policy"));
    assert.equal(h("x-powered-by"), null);
    console.log("   ↳ /healthy: CSP ✓ X-Frame-Options=DENY ✓ nosniff ✓ Referrer-Policy ✓");
  });

  test("админка закрыта от поисковиков (noindex)", async () => {
    const html = await (await fetch(`${WEB_URL}/admin`)).text();
    assert.match(html, /<meta name="robots" content="noindex, nofollow"/);
  });

  test("в коде сайта нет секретов (пароль админа, секрет cookie)", async () => {
    const html = await (await fetch(`${WEB_URL}/healthy`)).text();
    const scripts = [...html.matchAll(/src="(\/_next\/static\/[^"]+\.js)"/g)].map((m) => m[1]);
    let bundle = html;
    for (const src of scripts) bundle += await (await fetch(WEB_URL + src)).text();
    console.log(`   ↳ проверено файлов JS: ${scripts.length}`);
    for (const secret of [process.env.ADMIN_PASSWORD ?? "Baklazhan-Admin-2026", "COOKIE_SECRET", "DATABASE_URL"]) {
      assert.ok(!bundle.includes(secret), `в бандле найдено «${secret}»`);
    }
  });
});
