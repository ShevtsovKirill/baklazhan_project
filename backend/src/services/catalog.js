import { query } from "../db/pool.js";

// Чтение каталога из базы. Ответы в том же формате, что и типы фронтенда (src/types/catalog.ts).

const PRODUCT_COLUMNS = `
  p.id, p.category_slug, p.name, p.emoji, p.tile_color, p.price, p.old_price, p.unit, p.rating,
  p.country, p.is_from_kazakhstan, p.is_special, p.is_active, c.mode_id, c.is_age_restricted`;

/** Строка из базы → объект Product, как во фронтенде */
export function toProduct(row) {
  return {
    id: row.id,
    category: row.category_slug,
    mode: row.mode_id,
    name: row.name,
    emoji: row.emoji,
    tileColor: row.tile_color,
    price: row.price,
    ...(row.old_price !== null && { oldPrice: row.old_price }),
    unit: row.unit,
    rating: row.rating,
    country: row.country,
    isFromKazakhstan: row.is_from_kazakhstan,
    isSpecial: row.is_special,
    isActive: row.is_active,
    isAgeRestricted: row.is_age_restricted,
  };
}

/**
 * Сортировка выбирается из белого списка, а не подставляется из запроса в SQL —
 * так ORDER BY тоже защищён от инъекций.
 */
const ORDER_BY = {
  recommended: "m.sort_order, c.sort_order, p.id",
  "price-asc": "p.price ASC, p.id",
  "price-desc": "p.price DESC, p.id",
  rating: "p.rating DESC, p.id",
};

/**
 * Список товаров с фильтрами.
 * @param filters { mode?, category?, search?, maxPrice?, sort, includeAdult, includeInactive }
 */
export async function listProducts(filters) {
  const where = [];
  const params = [];
  const add = (sql, value) => {
    params.push(value);
    where.push(sql.replace("?", `$${params.length}`));
  };

  if (!filters.includeInactive) where.push("p.is_active");
  if (!filters.includeAdult) where.push("c.mode_id <> 'adult'");
  if (filters.mode) add("c.mode_id = ?", filters.mode);
  if (filters.category) add("p.category_slug = ?", filters.category);
  if (filters.search) add("p.name ILIKE ?", `%${filters.search.replace(/[\\%_]/g, "\\$&")}%`);
  if (filters.maxPrice) add("p.price <= ?", filters.maxPrice);

  const { rows } = await query(
    `SELECT ${PRODUCT_COLUMNS}
       FROM products p
       JOIN categories c ON c.slug = p.category_slug
       JOIN modes m ON m.id = c.mode_id
      ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY ${ORDER_BY[filters.sort ?? "recommended"]}`,
    params,
  );
  return rows.map(toProduct);
}

export async function getProduct(id, { includeInactive = false } = {}) {
  const { rows } = await query(
    `SELECT ${PRODUCT_COLUMNS}
       FROM products p JOIN categories c ON c.slug = p.category_slug
      WHERE p.id = $1 ${includeInactive ? "" : "AND p.is_active"}`,
    [id],
  );
  return rows[0] ? toProduct(rows[0]) : null;
}

/** Режимы со своими категориями */
export async function listModes() {
  const { rows: modes } = await query("SELECT id, label FROM modes ORDER BY sort_order");
  const { rows: categories } = await query(
    `SELECT slug, mode_id, title, description, is_accented, is_framed, is_age_restricted
       FROM categories ORDER BY sort_order`,
  );
  return modes.map((mode) => ({
    ...mode,
    categories: categories
      .filter((c) => c.mode_id === mode.id)
      .map((c) => ({
        slug: c.slug,
        title: c.title,
        ...(c.description && { description: c.description }),
        isAccented: c.is_accented,
        isFramed: c.is_framed,
        isAgeRestricted: c.is_age_restricted,
      })),
  }));
}
