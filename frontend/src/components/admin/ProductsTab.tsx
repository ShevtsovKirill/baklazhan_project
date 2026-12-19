"use client";

import { useCallback, useEffect, useState } from "react";
import { MODES, MODE_ORDER } from "@/data/modes";
import { ApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import styles from "@/styles/admin/Admin.module.css";
import type { Product } from "@/types/catalog";
import type { AdminApi } from "./AdminApp";
import { ProductForm } from "./ProductForm";

type AdminProduct = Product & { isActive: boolean; mode: string };

/** Товары: список (READ), добавление (CREATE), правка (UPDATE), удаление (DELETE) */
export function ProductsTab({ adminApi }: { adminApi: AdminApi }) {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<AdminProduct | "new" | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    adminApi<{ products: AdminProduct[] }>("/products")
      .then((data) => setProducts(data.products))
      .catch((e: ApiError) => setError(e.message));
  }, [adminApi]);

  useEffect(load, [load]);

  async function remove(product: AdminProduct) {
    if (!window.confirm(`Удалить «${product.name}»? Это действие нельзя отменить.`)) return;
    try {
      await adminApi(`/products/${product.id}`, { method: "DELETE" });
      load();
    } catch (e) {
      setError((e as ApiError).message);
    }
  }

  const query = search.trim().toLowerCase();
  const visible = products.filter((p) => !query || p.name.toLowerCase().includes(query) || String(p.id) === query);
  const categoryTitle = new Map(
    MODE_ORDER.flatMap((mode) => MODES[mode].categories.map((c) => [c.slug, `${MODES[mode].label} · ${c.title}`])),
  );

  return (
    <section className={styles.card}>
      <div className={styles.cardHeader}>
        <h2>Товары ({products.length})</h2>
        <input
          className={styles.search}
          placeholder="Поиск по названию или id"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button type="button" className={styles.primarySmall} onClick={() => setEditing("new")}>
          + Добавить товар
        </button>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {editing && (
        <ProductForm
          adminApi={adminApi}
          product={editing === "new" ? null : editing}
          onDone={() => {
            setEditing(null);
            load();
          }}
          onCancel={() => setEditing(null)}
        />
      )}

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>id</th>
              <th></th>
              <th>Название</th>
              <th>Категория</th>
              <th>Цена</th>
              <th>Рейтинг</th>
              <th>В продаже</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {visible.map((p) => (
              <tr key={p.id} className={p.isActive ? undefined : styles.muted}>
                <td>{p.id}</td>
                <td className={styles.emoji}>{p.emoji}</td>
                <td>{p.name}</td>
                <td>{categoryTitle.get(p.category) ?? p.category}</td>
                <td>
                  {formatPrice(p.price)}
                  {p.oldPrice && <s className={styles.oldPrice}>{formatPrice(p.oldPrice)}</s>}
                </td>
                <td>{p.rating}</td>
                <td>{p.isActive ? "да" : "нет"}</td>
                <td className={styles.actions}>
                  <button type="button" onClick={() => setEditing(p)}>
                    Изменить
                  </button>
                  <button type="button" className={styles.danger} onClick={() => remove(p)}>
                    Удалить
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
