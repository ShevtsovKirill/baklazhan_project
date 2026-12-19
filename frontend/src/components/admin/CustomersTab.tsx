"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import styles from "@/styles/admin/Admin.module.css";
import type { AdminCustomer } from "@/types/account";
import type { AdminApi } from "./AdminApp";

const DATE = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", year: "numeric" });

/** Покупатели: кто зарегистрирован, сколько заказал; блокировка и разблокировка */
export function CustomersTab({ adminApi }: { adminApi: AdminApi }) {
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(() => {
    adminApi<{ customers: AdminCustomer[] }>("/customers")
      .then((data) => setCustomers(data.customers))
      .catch((e: ApiError) => setError(e.message));
  }, [adminApi]);

  useEffect(load, [load]);

  async function toggle(customer: AdminCustomer) {
    const action = customer.isActive ? "Заблокировать" : "Разблокировать";
    if (!window.confirm(`${action} ${customer.name} (${customer.email})?`)) return;
    try {
      await adminApi(`/customers/${customer.id}`, { method: "PATCH", body: { isActive: !customer.isActive } });
      load();
    } catch (e) {
      setError((e as ApiError).message);
    }
  }

  const query = search.trim().toLowerCase();
  const visible = query
    ? customers.filter((c) => c.name.toLowerCase().includes(query) || c.email.includes(query))
    : customers;

  return (
    <section className={styles.card}>
      <div className={styles.cardHeader}>
        <h2>Покупатели ({customers.length})</h2>
        <input
          className={styles.search}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск по имени или e-mail"
          aria-label="Поиск покупателя"
        />
      </div>
      {error && <div className={styles.error}>{error}</div>}
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Покупатель</th>
              <th>Телефон</th>
              <th>С нами с</th>
              <th>Заказов</th>
              <th>На сумму</th>
              <th>Статус</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {visible.map((c) => (
              <tr key={c.id} className={c.isActive ? undefined : styles.muted}>
                <td>
                  <strong>{c.name}</strong>
                  <br />
                  {c.email}
                </td>
                <td>{c.phone ?? "—"}</td>
                <td>{DATE.format(new Date(c.createdAt))}</td>
                <td>{c.ordersCount}</td>
                <td>{formatPrice(c.ordersTotal)}</td>
                <td>{c.isActive ? "Активен" : "Заблокирован"}</td>
                <td className={styles.actions}>
                  <button type="button" className={c.isActive ? styles.danger : undefined} onClick={() => toggle(c)}>
                    {c.isActive ? "Заблокировать" : "Разблокировать"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {visible.length === 0 && <p>Покупателей пока нет.</p>}
    </section>
  );
}
