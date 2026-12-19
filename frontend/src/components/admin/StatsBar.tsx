"use client";

import { useEffect, useState } from "react";
import { formatPrice } from "@/lib/format";
import styles from "@/styles/admin/Admin.module.css";
import type { AdminApi } from "./AdminApp";

interface Stats {
  products: number;
  orders: number;
  newOrders: number;
  revenue: number;
  feedback: number;
  averageRating: number | null;
}

/** Сводка сверху админки (GET /api/admin/stats) */
export function StatsBar({ adminApi, version }: { adminApi: AdminApi; version: number }) {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    adminApi<Stats>("/stats").then(setStats).catch(() => {});
  }, [adminApi, version]);

  if (!stats) return null;

  const items = [
    ["Новых заказов", stats.newOrders],
    ["Всего заказов", stats.orders],
    ["Выручка", formatPrice(stats.revenue)],
    ["Товаров", stats.products],
    ["Отзывов", stats.feedback],
    ["Средняя оценка", stats.averageRating ? `${stats.averageRating} ★` : "—"],
  ];

  return (
    <div className={styles.stats}>
      {items.map(([label, value]) => (
        <div key={label} className={styles.stat}>
          <div className={styles.statValue}>{value}</div>
          <div className={styles.statLabel}>{label}</div>
        </div>
      ))}
    </div>
  );
}
