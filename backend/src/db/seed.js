import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import bcrypt from "bcryptjs";
import { config } from "../config.js";
import { pool, transaction } from "./pool.js";

// Заполняет базу каталогом (db/catalog-seed.json — те же товары, что были во фронтенде)
// и создаёт первого администратора из ADMIN_USERNAME / ADMIN_PASSWORD.
// Повторный запуск безопасен: существующие записи обновляются, а не дублируются.

export async function seedCatalog() {
  const modes = JSON.parse(await readFile(new URL("../../db/catalog-seed.json", import.meta.url), "utf8"));

  await transaction(async (client) => {
    for (const [modeIndex, mode] of modes.entries()) {
      await client.query(
        `INSERT INTO modes (id, label, sort_order) VALUES ($1, $2, $3)
         ON CONFLICT (id) DO UPDATE SET label = EXCLUDED.label, sort_order = EXCLUDED.sort_order`,
        [mode.id, mode.label, modeIndex],
      );

      for (const [index, c] of mode.categories.entries()) {
        await client.query(
          `INSERT INTO categories (slug, mode_id, title, description, is_accented, is_framed, is_age_restricted, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (slug) DO UPDATE SET mode_id = EXCLUDED.mode_id, title = EXCLUDED.title,
             description = EXCLUDED.description, is_accented = EXCLUDED.is_accented,
             is_framed = EXCLUDED.is_framed, is_age_restricted = EXCLUDED.is_age_restricted,
             sort_order = EXCLUDED.sort_order`,
          [c.slug, mode.id, c.title, c.description ?? null, !!c.isAccented, !!c.isFramed, !!c.isAgeRestricted, index],
        );
      }

      for (const p of mode.products) {
        await client.query(
          `INSERT INTO products (id, category_slug, name, emoji, tile_color, price, old_price, unit, rating,
                                 country, is_from_kazakhstan, is_special)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           ON CONFLICT (id) DO NOTHING`,
          [p.id, p.category, p.name, p.emoji, p.tileColor, p.price, p.oldPrice ?? null, p.unit, p.rating,
            p.country, !!p.isFromKazakhstan, !!p.isSpecial],
        );
      }
    }
    // следующий новый товар получит id больше всех существующих
    await client.query(`SELECT setval('products_id_seq', (SELECT COALESCE(MAX(id), 1) FROM products))`);
  });

  return modes.reduce((sum, mode) => sum + mode.products.length, 0);
}

export async function seedAdmin(username, password) {
  if (!username || !password) return false;
  if (password.length < 10) throw new Error("ADMIN_PASSWORD должен быть не короче 10 символов");
  const hash = await bcrypt.hash(password, config.security.bcryptRounds);
  await pool.query(
    `INSERT INTO admin_users (username, password_hash) VALUES ($1, $2)
     ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash,
       failed_attempts = 0, locked_until = NULL`,
    [username, hash],
  );
  return true;
}

/** Демо-покупатель для показа «Моих заказов» (DEMO_CUSTOMER_EMAIL / DEMO_CUSTOMER_PASSWORD) */
export async function seedCustomer(email, password, name = "Демо Покупатель") {
  if (!email || !password) return false;
  const hash = await bcrypt.hash(password, config.security.bcryptRounds);
  await pool.query(
    `INSERT INTO customers (email, name, phone, password_hash) VALUES (lower($1), $2, '+77770000000', $3)
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, is_active = TRUE,
       failed_attempts = 0, locked_until = NULL`,
    [email, name, hash],
  );
  return true;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const count = await seedCatalog();
  console.log(`Каталог загружен: ${count} товаров`);
  if (await seedAdmin(process.env.ADMIN_USERNAME, process.env.ADMIN_PASSWORD)) {
    console.log(`Администратор «${process.env.ADMIN_USERNAME}» готов`);
  }
  if (await seedCustomer(process.env.DEMO_CUSTOMER_EMAIL, process.env.DEMO_CUSTOMER_PASSWORD)) {
    console.log(`Демо-покупатель «${process.env.DEMO_CUSTOMER_EMAIL}» готов`);
  }
  await pool.end();
}
