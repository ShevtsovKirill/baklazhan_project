"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import styles from "@/styles/account/Account.module.css";
import { ORDER_STATUS_LABELS, type Order } from "@/types/order";

const DATE = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/** Мои заказы: состав, сумма, статус; новый заказ можно отменить */
export function MyOrders({ csrfToken }: { csrfToken: string }) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api<{ orders: Order[] }>("/account/orders")
      .then((data) => setOrders(data.orders))
      .catch((e: ApiError) => setError(e.message));
  }, []);

  useEffect(load, [load]);

  async function cancel(order: Order) {
    if (!window.confirm(`Отменить заказ №${order.number}?`)) return;
    try {
      await api(`/account/orders/${order.id}/cancel`, { method: "PATCH", csrfToken });
      load();
    } catch (e) {
      setError((e as ApiError).message);
    }
  }

  return (
    <section className={styles.card}>
      <h2 className={styles.cardTitle}>Мои заказы</h2>
      {error && <div className={styles.error}>{error}</div>}
      {orders === null && !error && <p className={styles.muted}>Загрузка…</p>}
      {orders?.length === 0 && (
        <p className={styles.muted}>Заказов пока нет. Оформите заказ, когда вошли в аккаунт, и он появится здесь.</p>
      )}
      <ul className={styles.orders}>
        {orders?.map((order) => (
          <li key={order.id} className={styles.order}>
            <div className={styles.orderHead}>
              <strong>Заказ №{order.number}</strong>
              <span className={styles.status} data-status={order.status}>
                {ORDER_STATUS_LABELS[order.status]}
              </span>
            </div>
            <p className={styles.muted}>
              {DATE.format(new Date(order.createdAt))} · {order.customer.address}
            </p>
            <ul className={styles.items}>
              {order.items?.map((item) => (
                <li key={`${order.id}-${item.name}`}>
                  {item.name} × {item.quantity} <span>{formatPrice(item.sum)}</span>
                </li>
              ))}
            </ul>
            <div className={styles.orderFoot}>
              <span>
                Итого <strong>{formatPrice(order.total)}</strong>
                {order.delivery > 0 ? ` (доставка ${formatPrice(order.delivery)})` : " (доставка бесплатно)"}
              </span>
              {order.status === "new" && (
                <button type="button" className={styles.linkButton} onClick={() => cancel(order)}>
                  Отменить
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
