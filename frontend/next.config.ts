import type { NextConfig } from "next";

// Адрес сервера API. Браузер обращается к /api/... на этом же сайте,
// а Next.js пересылает запрос на бэкенд — так cookie работают без CORS.
const API_URL = process.env.API_URL ?? "http://localhost:4000";
// Сервис рекомендаций «Подобрали для вас» (Python + FastAPI, папка recommendations/)
const RECO_URL = process.env.RECO_URL ?? "http://localhost:8000";

const isDev = process.env.NODE_ENV !== "production";

// Content Security Policy: откуда странице разрешено загружать скрипты, стили и данные.
// Next.js встраивает небольшие inline-скрипты, поэтому нужен 'unsafe-inline';
// 'unsafe-eval' — только в режиме разработки (для горячей перезагрузки).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false, // не сообщаем, что сайт на Next.js

  async rewrites() {
    return [
      // /api/reco/* — сервис рекомендаций; правило стоит первым, потому что Next.js берёт первое совпадение
      { source: "/api/reco/:path*", destination: `${RECO_URL}/api/:path*` },
      { source: "/api/:path*", destination: `${API_URL}/api/:path*` },
    ];
  },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
