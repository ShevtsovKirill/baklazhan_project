import { Router } from "express";
import { isAgeVerified } from "../middleware/age.js";
import { parse } from "../lib/http.js";
import { orderCreate, uuidParam } from "../lib/schemas.js";
import { cancelOrderByCustomer, createOrder, getOrderForCustomer } from "../services/orders.js";

// Заказы покупателя.
//   POST  /api/orders             — оформить заказ (суммы считает сервер)
//   GET   /api/orders/:id         — посмотреть свой заказ   (заголовок X-Order-Token)
//   PATCH /api/orders/:id/cancel  — отменить свой заказ      (заголовок X-Order-Token)

export const ordersRouter = Router();

ordersRouter.post("/", async (req, res) => {
  const data = parse(orderCreate, req.body);
  const { order, accessToken } = await createOrder(data, { isAgeVerified: isAgeVerified(req) });
  res.status(201).location(`/api/orders/${order.id}`).json({ order, accessToken });
});

ordersRouter.get("/:id", async (req, res) => {
  const { id } = parse(uuidParam, req.params);
  res.json({ order: await getOrderForCustomer(id, req.get("x-order-token")) });
});

ordersRouter.patch("/:id/cancel", async (req, res) => {
  const { id } = parse(uuidParam, req.params);
  res.json({ order: await cancelOrderByCustomer(id, req.get("x-order-token")) });
});
