"use client";

import { useState } from "react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { ApiError, api } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { lastOrderStore } from "@/lib/storage";
import styles from "@/styles/cart/Checkout.module.css";
import { ORDER_STATUS_LABELS, type Order } from "@/types/order";

/** Шаг 3 корзины: заказ принят — номер, состав, статус и отмена */
export function OrderSuccess({ initialOrder, onClose }: { initialOrder: Order; onClose: () => void }) {
  const [order, setOrder] = useState(initialOrder);
  const [error, setError] = useState("");

  async function request(path: string, method: "GET" | "PATCH") {
    const saved = lastOrderStore.get();
    if (!saved) return;
    try {
      const { order: fresh } = await api<{ order: Order }>(path, { method, orderToken: saved.accessToken });
      setOrder(fresh);
      setError("");
    } catch (e) {
      setError((e as ApiError).message);
    }
  }

  return (
    <div className={styles.success}>
      <div className={styles.successIcon}>{order.status === "cancelled" ? "🚫" : "✅"}</div>
      <h3 className={styles.successTitle}>Заказ №{order.number}</h3>
      <div className={styles.status}>Статус: {ORDER_STATUS_LABELS[order.status]}</div>

      <ul className={styles.items}>
        {order.items?.map((item) => (
          <li key={item.name}>
            <span>
              {item.name} × {item.quantity}
            </span>
            <span>{formatPrice(item.sum)}</span>
          </li>
        ))}
        <li>
          <span>Доставка</span>
          <span>{order.delivery ? formatPrice(order.delivery) : "Бесплатно"}</span>
        </li>
        <li className={styles.itemsTotal}>
          <span>Итого</span>
          <span>{formatPrice(order.total)}</span>
        </li>
      </ul>

      <p className={styles.hint}>
        Курьер позвонит по номеру {order.customer.phone} перед доставкой.
        {order.hasAgeRestricted && " Подготовьте удостоверение личности."}
      </p>

      {error && <div className={styles.error}>{error}</div>}

      <PrimaryButton onClick={onClose}>Продолжить покупки</PrimaryButton>
      <div className={styles.secondaryRow}>
        <button type="button" onClick={() => request(`/orders/${order.id}`, "GET")}>
          Обновить статус
        </button>
        {order.status === "new" && (
          <button type="button" onClick={() => request(`/orders/${order.id}/cancel`, "PATCH")}>
            Отменить заказ
          </button>
        )}
      </div>
    </div>
  );
}
