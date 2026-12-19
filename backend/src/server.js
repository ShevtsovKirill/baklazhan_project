import { createApp } from "./app.js";
import { config } from "./config.js";
import { pool } from "./db/pool.js";

// Точка входа: npm start → http://localhost:4000

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`🍆 API «Баклажан Маркет»: http://localhost:${config.port}/api/health`);
});

// защита от медленных клиентов (Slowloris): ограничиваем время на заголовки и весь запрос
server.headersTimeout = 10_000;
server.requestTimeout = 15_000;

// аккуратное завершение: Ctrl+C закрывает сервер и соединения с базой
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => pool.end().then(() => process.exit(0)));
  });
}
