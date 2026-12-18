// Проверка перед тестами: отвечают ли бэкенд и фронтенд по адресам из .env.
import { API_URL, WEB_URL } from "../tests/_client.js";

let ok = true;
for (const [name, url] of [["Бэкенд (API)", `${API_URL}/api/products`], ["Фронтенд", WEB_URL]]) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: "manual" });
    console.log(`✔ ${name}: ${url} → HTTP ${res.status}`);
  } catch {
    ok = false;
    console.log(`✖ ${name}: ${url} не отвечает`);
  }
}
if (!ok) {
  console.log("\nСначала запустите приложение (база, бэкенд :4000, фронтенд :3000) — см. README.md → «Запуск».");
  process.exit(1);
}
