import { Router } from "express";
import { query } from "../db/pool.js";
import { parse } from "../lib/http.js";
import { feedbackCreate } from "../lib/schemas.js";

// Отзывы покупателей.
//   POST /api/feedback        — оставить отзыв
//   GET  /api/feedback/stats  — средняя оценка и распределение (без текстов и контактов)

export const feedbackRouter = Router();

feedbackRouter.post("/", async (req, res) => {
  const data = parse(feedbackCreate, req.body);
  const { rows } = await query(
    `INSERT INTO feedback (name, email, rating, message, page)
     VALUES ($1, $2, $3, $4, $5) RETURNING id, created_at`,
    [data.name || null, data.email || null, data.rating, data.message, data.page ?? null],
  );
  res.status(201).json({ feedback: { id: rows[0].id, createdAt: rows[0].created_at } });
});

feedbackRouter.get("/stats", async (_req, res) => {
  const { rows } = await query(
    `SELECT rating, COUNT(*)::int AS count FROM feedback WHERE status <> 'archived' GROUP BY rating`,
  );
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const row of rows) distribution[row.rating] = row.count;
  const count = rows.reduce((sum, row) => sum + row.count, 0);
  const average = count ? rows.reduce((sum, row) => sum + row.rating * row.count, 0) / count : null;
  res.json({ count, average: average && Math.round(average * 10) / 10, distribution });
});
