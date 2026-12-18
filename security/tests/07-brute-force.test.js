import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { ADMIN, createClient, evidence } from "./_client.js";

// Brute Force — подбор пароля перебором.
// Защита:
//   1) пароль хранится как bcrypt-хэш (cost 12 ≈ 250 мс на проверку) — офлайн-перебор медленный;
//   2) блокировка аккаунта на 15 минут после 5 неверных паролей подряд;
//   3) лимит 10 неудачных входов за 15 минут с одного IP (успешные не считаются);
//   4) одинаковый ответ и время для «нет такого логина» и «неверный пароль».
//
// ⚠ Этот тест ПОСЛЕДНИЙ: после него аккаунт заблокирован на 15 минут, а вход с этого IP — до
// перезапуска сервера. Снять блокировку: в backend выполнить `npm run db:seed` и перезапустить API.

const LOCK_USER = process.env.LOCKOUT_USERNAME ?? ADMIN.username;
const api = createClient();

describe("Brute Force", () => {
  test(`после 5 неверных паролей аккаунт «${LOCK_USER}» блокируется (423) — даже для верного пароля`, async () => {
    const statuses = [];
    const times = [];
    for (let i = 1; i <= 5; i++) {
      const res = await api.post("/api/auth/login", { username: LOCK_USER, password: `guess-${i}` }, { noRetry: true });
      statuses.push(res.status);
      times.push(res.ms);
    }
    const avg = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
    console.log(`   ↳ 5 неверных паролей: ${statuses.join(" ")}; в среднем ${avg} мс на попытку (bcrypt)`);
    assert.ok(statuses.every((s) => s === 401));
    // bcrypt cost 12: одна проверка ≈ 0.1–0.3 с → перебор миллиона паролей занял бы дни даже без лимитов
    assert.ok(avg >= 80, "проверка пароля намеренно медленная");

    const res = await api.post("/api/auth/login", { username: LOCK_USER, password: ADMIN.password }, { noRetry: true });
    evidence("верный пароль после 5 ошибок", res);
    assert.equal(res.status, 423);
    assert.equal(res.body.error.code, "ACCOUNT_LOCKED");
  });

  test("перебор с одного IP останавливается лимитом (429)", async () => {
    const statuses = [];
    for (let i = 0; i < 15; i++) {
      const res = await api.post("/api/auth/login", { username: `user${i}`, password: "123456" }, { noRetry: true });
      statuses.push(res.status);
      if (res.status === 429) break;
    }
    console.log(`   ↳ ответы: ${statuses.join(" ")}`);
    assert.equal(statuses.at(-1), 429, "лимит сработал не позже 10-й неудачной попытки");
  });
});
