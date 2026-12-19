import pg from "pg";
import { config } from "../config.js";

// Пул соединений с PostgreSQL.
// Все запросы в проекте — параметризованные ($1, $2…): значения передаются
// отдельно от текста SQL, поэтому SQL-инъекция невозможна.

// NUMERIC (рейтинг) приходит строкой — превращаем в число
pg.types.setTypeParser(1700, (value) => Number(value));

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: 10, // не больше 10 одновременных соединений
  statement_timeout: 5000, // запрос дольше 5 с прерывается (защита от «тяжёлых» запросов)
  idleTimeoutMillis: 30000,
});

/** Короткая обёртка: const { rows } = await query("SELECT … WHERE id = $1", [id]) */
export function query(text, params) {
  return pool.query(text, params);
}

/** Выполняет fn внутри транзакции: либо всё сохранится, либо ничего */
export async function transaction(fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
