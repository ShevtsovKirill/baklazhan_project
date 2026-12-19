import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { pool } from "./pool.js";

// Создаёт таблицы из db/schema.sql.
//   npm run db:migrate          — создать недостающие таблицы
//   node src/db/migrate.js --reset — удалить всё и создать заново (данные пропадут!)

const TABLES = ["customer_sessions", "sessions", "admin_users", "feedback", "order_items", "orders", "customers", "products", "categories", "modes"];

export async function migrate({ reset = false } = {}) {
  if (reset) {
    await pool.query(`DROP TABLE IF EXISTS ${TABLES.join(", ")} CASCADE`);
  }
  const schema = await readFile(new URL("../../db/schema.sql", import.meta.url), "utf8");
  await pool.query(schema);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const reset = process.argv.includes("--reset");
  await migrate({ reset });
  console.log(reset ? "База пересоздана" : "Таблицы созданы");
  await pool.end();
}
