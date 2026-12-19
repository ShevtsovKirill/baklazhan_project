"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import styles from "@/styles/admin/Admin.module.css";
import { ORDER_STATUS_LABELS, type Order, type OrderStatus } from "@/types/order";
import type { AdminApi } from "./AdminApp";

const STATUSES = Object.keys(ORDER_STATUS_LABELS) as OrderStatus[];

/** Заказы: список с фильтром, состав заказа, смена статуса, удаление */
export function OrdersTab({ adminApi }: { adminApi: AdminApi }) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<OrderStatus | "">("");
  const [opened, setOpened] = useState<Order | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    adminApi<{ orders: Order[] }>(filter ? `/orders?status=${filter}` : "/orders")
      .then((data) => setOrders(data.orders))
      .catch((e: ApiError) => setError(e.message));
  }, [adminApi, filter]);

  useEffect(load, [load]);

  async function toggle(order: Order) {
    if (opened?.id === order.id) return setOpened(null);
    const { order: full } = await adminApi<{ order: Order }>(`/orders/${order.id}`);
    setOpened(full);
  }

  async function changeStatus(order: Order, status: OrderStatus) {
    try {
      await adminApi(`/orders/${order.id}`, { method: "PATCH", body: { status } });
      load();
    } catch (e) {
      setError((e as ApiError).message);
    }
  }

  async function remove(order: Order) {
    if (!window.confirm(`Удалить заказ №${order.number}?`)) return;
    await adminApi(`/orders/${order.id}`, { method: "DELETE" }).catch((e: ApiError) => setError(e.message));
    load();
  }

  return (
    <section className={styles.card}>
      <div className={styles.cardHeader}>
        <h2>Заказы ({orders.length})</h2>
        <select value={filter} onChange={(e) => setFilter(e.target.value as OrderStatus | "")}>
          <option value="">Все статусы</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {ORDER_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </div>

      {error && <div className={styles.error}>{error}</div>}
      {orders.length === 0 && <p className={styles.empty}>Заказов пока нет — оформите тестовый заказ на сайте.</p>}

      {orders.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>№</th>
                <th>Дата</th>
                <th>Покупатель</th>
                <th>Адрес</th>
                <th>Шт.</th>
                <th>Сумма</th>
                <th>Статус</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <Fragment key={order.id}>
                  <tr>
                    <td>
                      <button type="button" className={styles.linkButton} onClick={() => toggle(order)}>
                        {order.number} {opened?.id === order.id ? "▾" : "▸"}
                      </button>
                    </td>
                    <td>{new Date(order.createdAt).toLocaleString("ru-RU")}</td>
                    <td>
                      {order.customer.name}
                      <br />
                      <small>{order.customer.phone}</small>
                    </td>
                    <td>{order.customer.address}</td>
                    <td>{order.itemsCount}</td>
                    <td>
                      {formatPrice(order.total)} {order.hasAgeRestricted && "🔞"}
                    </td>
                    <td>
                      <select value={order.status} onChange={(e) => changeStatus(order, e.target.value as OrderStatus)}>
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {ORDER_STATUS_LABELS[s]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className={styles.actions}>
                      <button type="button" className={styles.danger} onClick={() => remove(order)}>
                        Удалить
                      </button>
                    </td>
                  </tr>
                  {opened?.id === order.id && (
                    <tr className={styles.details}>
                      <td colSpan={8}>
                        {opened.items?.map((item) => (
                          <div key={item.name}>
                            {item.name} — {item.quantity} × {formatPrice(item.price)} = {formatPrice(item.sum)}
                          </div>
                        ))}
                        <div>Доставка: {opened.delivery ? formatPrice(opened.delivery) : "бесплатно"}</div>
                        {opened.comment && <div>Комментарий: {opened.comment}</div>}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
