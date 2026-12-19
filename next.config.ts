import type { NextConfig } from "next";

// Страницы сайта статические: все режимы и категории собираются заранее
// (см. generateStaticParams в app/[mode]).
//
// /api/* проксируется на Python-бэкенд рекомендаций (папка backend/), поэтому браузер
// ходит только на свой же адрес — без CORS и блокировок запросов на другой порт.
const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
};

export default nextConfig;
