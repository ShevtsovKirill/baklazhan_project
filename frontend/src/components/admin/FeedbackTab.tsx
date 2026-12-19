"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import styles from "@/styles/admin/Admin.module.css";
import type { AdminApi } from "./AdminApp";

interface Feedback {
  id: number;
  name: string | null;
  email: string | null;
  rating: number;
  message: string;
  page: string | null;
  status: "new" | "read" | "archived";
  createdAt: string;
}

const STATUS_LABELS = { new: "Новый", read: "Прочитан", archived: "В архиве" } as const;

/** Отзывы покупателей: чтение, смена статуса, удаление */
export function FeedbackTab({ adminApi }: { adminApi: AdminApi }) {
  const [items, setItems] = useState<Feedback[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    adminApi<{ feedback: Feedback[] }>("/feedback")
      .then((data) => setItems(data.feedback))
      .catch((e: ApiError) => setError(e.message));
  }, [adminApi]);

  useEffect(load, [load]);

  async function setStatus(item: Feedback, status: Feedback["status"]) {
    await adminApi(`/feedback/${item.id}`, { method: "PATCH", body: { status } }).catch((e: ApiError) =>
      setError(e.message),
    );
    load();
  }

  async function remove(item: Feedback) {
    if (!window.confirm("Удалить отзыв?")) return;
    await adminApi(`/feedback/${item.id}`, { method: "DELETE" }).catch((e: ApiError) => setError(e.message));
    load();
  }

  return (
    <section className={styles.card}>
      <div className={styles.cardHeader}>
        <h2>Отзывы ({items.length})</h2>
      </div>
      {error && <div className={styles.error}>{error}</div>}
      {items.length === 0 && <p className={styles.empty}>Отзывов пока нет.</p>}

      <div className={styles.feedbackList}>
        {items.map((item) => (
          <article key={item.id} className={styles.feedbackItem}>
            <div className={styles.feedbackTop}>
              <span className={styles.stars} aria-label={`Оценка ${item.rating} из 5`}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <span key={star} className={star <= item.rating ? undefined : styles.starOff}>
                    ★
                  </span>
                ))}
              </span>
              <span>{item.name || "Аноним"}</span>
              {item.email && <span>{item.email}</span>}
              {item.page && <code>{item.page}</code>}
              <span className={styles.date}>{new Date(item.createdAt).toLocaleString("ru-RU")}</span>
            </div>
            {/* React экранирует текст: даже <script> из отзыва покажется как обычные символы */}
            <p>{item.message}</p>
            <div className={styles.actions}>
              <select value={item.status} onChange={(e) => setStatus(item, e.target.value as Feedback["status"])}>
                {Object.entries(STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <button type="button" className={styles.danger} onClick={() => remove(item)}>
                Удалить
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
