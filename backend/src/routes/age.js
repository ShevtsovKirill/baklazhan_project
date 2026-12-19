import { Router } from "express";
import { config } from "../config.js";
import { AGE_COOKIE, ageCookieOptions, isAgeVerified } from "../middleware/age.js";
import { HttpError, parse } from "../lib/http.js";
import { birthDate } from "../lib/schemas.js";
import { calculateAge } from "../services/age.js";

// Проверка возраста для режима 21+.
//   POST   /api/age/verify  { day, month, year } — проверить дату и выдать подписанную cookie
//   GET    /api/age/status  — { verified: true/false }
//   DELETE /api/age         — забыть подтверждение

export const ageRouter = Router();

ageRouter.post("/verify", (req, res) => {
  const date = parse(birthDate, req.body);

  const check = new Date(date.year, date.month - 1, date.day);
  if (check.getMonth() !== date.month - 1) {
    throw new HttpError(400, "INVALID_DATE", "Такой даты не существует");
  }
  if (calculateAge(date) < config.shop.minAge) {
    throw new HttpError(403, "TOO_YOUNG", `Доступ запрещён: вам ещё нет ${config.shop.minAge} года`);
  }

  res.cookie(AGE_COOKIE, "21+", ageCookieOptions());
  res.json({ verified: true });
});

ageRouter.get("/status", (req, res) => {
  res.json({ verified: isAgeVerified(req) });
});

ageRouter.delete("/", (_req, res) => {
  res.clearCookie(AGE_COOKIE, { ...ageCookieOptions(), maxAge: undefined });
  res.json({ verified: false });
});
