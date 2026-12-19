import { config } from "../config.js";
import { query, transaction } from "../db/pool.js";
import { HttpError, randomToken, sha256 } from "../lib/http.js";

// Логика заказов. Главное правило: цены и суммы считает СЕРВЕР по ценам из базы.
// Клиент присылает только id товаров и количество — подменить цену нельзя.

export function getDeliveryPrice(subtotal) {
  return subtotal >= config.shop.freeDeliveryThreshold ? 0 : config.shop.deliveryPrice;
}

/** Строка заказа из базы → объект для ответа API */
function toOrder(row, items) {
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    customer: { name: row.customer_name, phone: row.phone, address: row.address },
    comment: row.comment,
    subtotal: row.subtotal,
    delivery: row.delivery,
    total: row.total,
    hasAgeRestricted: row.has_age_restricted,
    customerId: row.customer_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(items && {
      items: items.map((item) => ({
        productId: item.product_id,
        name: item.product_name,
        price: item.price,
        quantity: item.quantity,
        sum: item.price * item.quantity,
      })),
    }),
  };
}

/**
 * Создаёт заказ.
 * @returns { order, accessToken } — токен показывается один раз, в базе только его хэш
 */
export async function createOrder({ items, customer, comment }, { isAgeVerified, customerId = null }) {
  return transaction(async (client) => {
    // актуальные цены и признак «21+» из базы
    const ids = items.map((item) => item.productId);
    const { rows: products } = await client.query(
      `SELECT p.id, p.name, p.price, c.is_age_restricted, c.mode_id
         FROM products p JOIN categories c ON c.slug = p.category_slug
        WHERE p.id = ANY($1::int[]) AND p.is_active`,
      [ids],
    );
    const byId = new Map(products.map((p) => [p.id, p]));

    const missing = ids.filter((id) => !byId.has(id));
    if (missing.length) {
      throw new HttpError(422, "PRODUCT_UNAVAILABLE", "Некоторых товаров уже нет в продаже", { productIds: missing });
    }

    const hasAgeRestricted = products.some((p) => p.is_age_restricted || p.mode_id === "adult");
    if (hasAgeRestricted && !isAgeVerified) {
      throw new HttpError(403, "AGE_VERIFICATION_REQUIRED", "Для заказа товаров 21+ подтвердите возраст");
    }

    const subtotal = items.reduce((sum, item) => sum + byId.get(item.productId).price * item.quantity, 0);
    const delivery = getDeliveryPrice(subtotal);
    const accessToken = randomToken();

    const { rows } = await client.query(
      `INSERT INTO orders (access_token_hash, customer_name, phone, address, comment,
                           subtotal, delivery, total, has_age_restricted, customer_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [sha256(accessToken), customer.name, customer.phone, customer.address, comment || null,
        subtotal, delivery, subtotal + delivery, hasAgeRestricted, customerId],
    );
    const order = rows[0];

    const orderItems = [];
    for (const item of items) {
      const product = byId.get(item.productId);
      const { rows: inserted } = await client.query(
        `INSERT INTO order_items (order_id, product_id, product_name, price, quantity)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [order.id, product.id, product.name, product.price, item.quantity],
      );
      orderItems.push(inserted[0]);
    }

    return { order: toOrder(order, orderItems), accessToken };
  });
}

async function loadItems(orderId) {
  const { rows } = await query("SELECT * FROM order_items WHERE order_id = $1 ORDER BY id", [orderId]);
  return rows;
}

/** Заказ для покупателя: только при совпадении токена доступа */
export async function getOrderForCustomer(id, accessToken) {
  if (!accessToken) throw new HttpError(401, "ORDER_TOKEN_REQUIRED", "Нужен токен доступа к заказу");
  const { rows } = await query("SELECT * FROM orders WHERE id = $1 AND access_token_hash = $2", [
    id,
    sha256(accessToken),
  ]);
  // одинаковый ответ, если заказа нет и если токен чужой — нельзя узнать, существует ли заказ
  if (!rows[0]) throw new HttpError(404, "NOT_FOUND", "Заказ не найден");
  return toOrder(rows[0], await loadItems(id));
}

/** Покупатель может отменить заказ, пока его не подтвердили */
export async function cancelOrderByCustomer(id, accessToken) {
  const order = await getOrderForCustomer(id, accessToken);
  if (order.status !== "new") {
    throw new HttpError(409, "ORDER_LOCKED", "Заказ уже подтверждён — отменить можно по телефону");
  }
  await query("UPDATE orders SET status = 'cancelled', updated_at = now() WHERE id = $1", [id]);
  return { ...order, status: "cancelled" };
}

// ---------- для вошедшего покупателя ----------

/** Мои заказы: новые сверху, со строками заказа */
export async function listOrdersOfCustomer(customerId) {
  const { rows } = await query(
    "SELECT * FROM orders WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 100",
    [customerId],
  );
  if (rows.length === 0) return [];
  const { rows: items } = await query(
    "SELECT * FROM order_items WHERE order_id = ANY($1::uuid[]) ORDER BY id",
    [rows.map((row) => row.id)],
  );
  return rows.map((row) => toOrder(row, items.filter((item) => item.order_id === row.id)));
}

/** Покупатель отменяет СВОЙ заказ, пока его не подтвердили. Чужой заказ — 404, как будто его нет */
export async function cancelOrderOfCustomer(id, customerId) {
  const { rows } = await query("SELECT * FROM orders WHERE id = $1 AND customer_id = $2", [id, customerId]);
  if (!rows[0]) throw new HttpError(404, "NOT_FOUND", "Заказ не найден");
  if (rows[0].status !== "new") {
    throw new HttpError(409, "ORDER_LOCKED", "Заказ уже подтверждён — отменить можно по телефону");
  }
  const { rows: updated } = await query(
    "UPDATE orders SET status = 'cancelled', updated_at = now() WHERE id = $1 RETURNING *",
    [id],
  );
  return toOrder(updated[0], await loadItems(id));
}

// ---------- для админки ----------

export async function listOrders({ status } = {}) {
  const { rows } = await query(
    `SELECT o.*, COALESCE(SUM(i.quantity), 0)::int AS items_count
       FROM orders o LEFT JOIN order_items i ON i.order_id = o.id
      WHERE ($1::text IS NULL OR o.status = $1)
      GROUP BY o.id ORDER BY o.created_at DESC LIMIT 200`,
    [status ?? null],
  );
  return rows.map((row) => ({ ...toOrder(row), itemsCount: row.items_count }));
}

export async function getOrder(id) {
  const { rows } = await query("SELECT * FROM orders WHERE id = $1", [id]);
  if (!rows[0]) throw new HttpError(404, "NOT_FOUND", "Заказ не найден");
  return toOrder(rows[0], await loadItems(id));
}

export async function updateOrderStatus(id, status) {
  const { rows } = await query("UPDATE orders SET status = $2, updated_at = now() WHERE id = $1 RETURNING *", [
    id,
    status,
  ]);
  if (!rows[0]) throw new HttpError(404, "NOT_FOUND", "Заказ не найден");
  return toOrder(rows[0], await loadItems(id));
}

export async function deleteOrder(id) {
  const { rowCount } = await query("DELETE FROM orders WHERE id = $1", [id]);
  if (!rowCount) throw new HttpError(404, "NOT_FOUND", "Заказ не найден");
}
