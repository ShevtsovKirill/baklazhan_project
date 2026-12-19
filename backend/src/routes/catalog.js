import { Router } from "express";
import { isAgeVerified } from "../middleware/age.js";
import { HttpError, notFound, parse } from "../lib/http.js";
import { idParam, productQuery } from "../lib/schemas.js";
import { getProduct, listModes, listProducts } from "../services/catalog.js";

// Каталог для покупателей (только чтение).
//   GET /api/modes             — режимы и категории
//   GET /api/products          — товары с фильтрами (?mode=&category=&search=&maxPrice=&sort=)
//   GET /api/products/:id      — один товар

export const catalogRouter = Router();

catalogRouter.get("/modes", async (_req, res) => {
  res.json({ modes: await listModes() });
});

catalogRouter.get("/products", async (req, res) => {
  const filters = parse(productQuery, req.query);
  const verified = isAgeVerified(req);

  // товары 21+ — только после подтверждения возраста на сервере
  if (filters.mode === "adult" && !verified) {
    throw new HttpError(403, "AGE_VERIFICATION_REQUIRED", "Подтвердите возраст, чтобы смотреть товары 21+");
  }

  const products = await listProducts({ ...filters, includeAdult: verified });
  res.json({ products, count: products.length });
});

catalogRouter.get("/products/:id", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const product = await getProduct(id);
  if (!product) throw notFound("Товар");
  if (product.mode === "adult" && !isAgeVerified(req)) {
    throw new HttpError(403, "AGE_VERIFICATION_REQUIRED", "Подтвердите возраст, чтобы смотреть товары 21+");
  }
  res.json({ product });
});
