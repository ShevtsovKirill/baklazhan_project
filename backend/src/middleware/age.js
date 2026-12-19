import { config } from "../config.js";

// Подтверждение возраста хранится в подписанной cookie (HMAC с COOKIE_SECRET).
// Раньше (только фронтенд) достаточно было написать в localStorage
// baklazhan:age-verified = true. Подделать подписанную cookie без секрета сервера нельзя.

export const AGE_COOKIE = "bk_age";

export function ageCookieOptions() {
  return {
    httpOnly: true,
    signed: true,
    sameSite: "lax",
    secure: config.isProduction,
    maxAge: config.security.ageCookieTtlMs,
    path: "/api",
  };
}

export function isAgeVerified(req) {
  return req.signedCookies?.[AGE_COOKIE] === "21+";
}
