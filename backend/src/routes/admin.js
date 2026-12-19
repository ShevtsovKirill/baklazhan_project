import { Router } from "express";
import { query } from "../db/pool.js";
import { notFound, parse } from "../lib/http.js";
import { customerStatus, feedbackStatus, idParam, orderStatus, productInput, uuidParam } from "../lib/schemas.js";
import { requireAdmin, requireCsrf } from "../middleware/auth.js";
import { getProduct, listProducts } from "../services/catalog.js";
import { deleteOrder, getOrder, listOrders, updateOrderStatus } from "../services/orders.js";
import { z } from "zod";

// Админка: полный CRUD товаров, управление заказами и отзывами.
// Все маршруты — только для вошедшего администратора, изменения — только с CSRF-токеном.
//
//   Товары:   GET /products  GET /products/:id  POST /products  PUT /products/:id  DELETE /products/:id
//   Заказы:   GET /orders  GET /orders/:id  PATCH /orders/:id  DELETE /orders/:id
//   Отзывы:   GET /feedback  PATCH /feedback/:id  DELETE /feedback/:id
//   Покупатели: GET /customers  PATCH /customers/:id  (заблокировать / разблокировать)
//   Сводка:   GET /stats

export const adminRouter = Router();
adminRouter.use(requireAdmin, requireCsrf);

// ---------------- товары ----------------

const productValues = (p) => [
  p.categorySlug, p.name, p.emoji, p.tileColor, p.price, p.oldPrice, p.unit, p.rating, p.country,
  p.isFromKazakhstan, p.isSpecial, p.isActive,
];

adminRouter.get("/products", async (_req, res) => {
  const products = await listProducts({ includeAdult: true, includeInactive: true, sort: "recommended" });
  res.json({ products, count: products.length });
});

adminRouter.get("/products/:id", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const product = await getProduct(id, { includeInactive: true });
  if (!product) throw notFound("Товар");
  res.json({ product });
});

// CREATE
adminRouter.post("/products", async (req, res) => {
  const data = parse(productInput, req.body);
  const { rows } = await query(
    `INSERT INTO products (category_slug, name, emoji, tile_color, price, old_price, unit, rating, country,
                           is_from_kazakhstan, is_special, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
    productValues(data),
  );
  res.status(201).json({ product: await getProduct(rows[0].id, { includeInactive: true }) });
});

// UPDATE
adminRouter.put("/products/:id", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const data = parse(productInput, req.body);
  const { rowCount } = await query(
    `UPDATE products SET category_slug = $1, name = $2, emoji = $3, tile_color = $4, price = $5,
       old_price = $6, unit = $7, rating = $8, country = $9, is_from_kazakhstan = $10, is_special = $11,
       is_active = $12, updated_at = now()
     WHERE id = $13`,
    [...productValues(data), id],
  );
  if (!rowCount) throw notFound("Товар");
  res.json({ product: await getProduct(id, { includeInactive: true }) });
});

// DELETE (в старых заказах остаются название и цена — см. order_items)
adminRouter.delete("/products/:id", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const { rowCount } = await query("DELETE FROM products WHERE id = $1", [id]);
  if (!rowCount) throw notFound("Товар");
  res.status(204).end();
});

// ---------------- заказы ----------------

adminRouter.get("/orders", async (req, res) => {
  const { status } = parse(z.object({ status: orderStatus.shape.status.optional() }).strict(), req.query);
  const orders = await listOrders({ status });
  res.json({ orders, count: orders.length });
});

adminRouter.get("/orders/:id", async (req, res) => {
  const { id } = parse(uuidParam, req.params);
  res.json({ order: await getOrder(id) });
});

adminRouter.patch("/orders/:id", async (req, res) => {
  const { id } = parse(uuidParam, req.params);
  const { status } = parse(orderStatus, req.body);
  res.json({ order: await updateOrderStatus(id, status) });
});

adminRouter.delete("/orders/:id", async (req, res) => {
  const { id } = parse(uuidParam, req.params);
  await deleteOrder(id);
  res.status(204).end();
});

// ---------------- отзывы ----------------

adminRouter.get("/feedback", async (_req, res) => {
  const { rows } = await query(
    "SELECT id, name, email, rating, message, page, status, created_at AS \"createdAt\" FROM feedback ORDER BY created_at DESC LIMIT 500",
  );
  res.json({ feedback: rows, count: rows.length });
});

adminRouter.patch("/feedback/:id", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const { status } = parse(feedbackStatus, req.body);
  const { rows } = await query("UPDATE feedback SET status = $2 WHERE id = $1 RETURNING id, status", [id, status]);
  if (!rows[0]) throw notFound("Отзыв");
  res.json({ feedback: rows[0] });
});

adminRouter.delete("/feedback/:id", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const { rowCount } = await query("DELETE FROM feedback WHERE id = $1", [id]);
  if (!rowCount) throw notFound("Отзыв");
  res.status(204).end();
});

// ---------------- сводка для главной админки ----------------

adminRouter.get("/stats", async (_req, res) => {
  const { rows } = await query(`
    SELECT
      (SELECT COUNT(*) FROM products)::int AS products,
      (SELECT COUNT(*) FROM orders)::int AS orders,
      (SELECT COUNT(*) FROM orders WHERE status = 'new')::int AS "newOrders",
      (SELECT COALESCE(SUM(total), 0) FROM orders WHERE status <> 'cancelled')::int AS revenue,
      (SELECT COUNT(*) FROM feedback)::int AS feedback,
      (SELECT ROUND(AVG(rating)::numeric, 1) FROM feedback) AS "averageRating"`);
  res.json(rows[0]);
});

// ---------------- покупатели ----------------

adminRouter.get("/customers", async (_req, res) => {
  const { rows } = await query(
    `SELECT c.id, c.email, c.name, c.phone, c.is_active, c.created_at,
            COUNT(o.id)::int AS orders_count, COALESCE(SUM(o.total), 0)::int AS orders_total
       FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND o.status <> 'cancelled'
      GROUP BY c.id ORDER BY c.created_at DESC LIMIT 500`,
  );
  const customers = rows.map((c) => ({
    id: c.id,
    email: c.email,
    name: c.name,
    phone: c.phone,
    isActive: c.is_active,
    createdAt: c.created_at,
    ordersCount: c.orders_count,
    ordersTotal: c.orders_total,
  }));
  res.json({ customers, count: customers.length });
});

adminRouter.patch("/customers/:id", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const { isActive } = parse(customerStatus, req.body);
  const { rows } = await query("UPDATE customers SET is_active = $2 WHERE id = $1 RETURNING id, is_active", [
    id,
    isActive,
  ]);
  if (!rows[0]) throw notFound("Покупатель");
  // заблокированный покупатель сразу выходит со всех устройств
  if (!isActive) await query("DELETE FROM customer_sessions WHERE customer_id = $1", [id]);
  res.json({ customer: { id: rows[0].id, isActive: rows[0].is_active } });
});
