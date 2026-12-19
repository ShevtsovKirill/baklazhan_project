"use client";

import { useState, type FormEvent } from "react";
import { MODES, MODE_ORDER } from "@/data/modes";
import { ApiError } from "@/lib/api";
import styles from "@/styles/admin/Admin.module.css";
import type { Product } from "@/types/catalog";
import type { AdminApi } from "./AdminApp";

type AdminProduct = Product & { isActive: boolean };

interface ProductFormProps {
  adminApi: AdminApi;
  /** null — новый товар */
  product: AdminProduct | null;
  onDone: () => void;
  onCancel: () => void;
}

/** Форма товара: POST /api/admin/products или PUT /api/admin/products/:id */
export function ProductForm({ adminApi, product, onDone, onCancel }: ProductFormProps) {
  const [form, setForm] = useState({
    categorySlug: product?.category ?? "vegetables",
    name: product?.name ?? "",
    emoji: product?.emoji ?? "🛒",
    tileColor: product?.tileColor ?? "#f1e8ff",
    price: String(product?.price ?? ""),
    oldPrice: String(product?.oldPrice ?? ""),
    unit: product?.unit ?? "кг",
    rating: String(product?.rating ?? "4.5"),
    country: product?.country ?? "Казахстан",
    isFromKazakhstan: product?.isFromKazakhstan ?? false,
    isSpecial: product?.isSpecial ?? false,
    isActive: product?.isActive ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");

  const set = (field: keyof typeof form, value: string | boolean) => setForm((f) => ({ ...f, [field]: value }));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const body = {
      ...form,
      price: Number(form.price),
      oldPrice: form.oldPrice ? Number(form.oldPrice) : null,
      rating: Number(form.rating),
    };
    try {
      await adminApi(product ? `/products/${product.id}` : "/products", {
        method: product ? "PUT" : "POST",
        body,
      });
      onDone();
    } catch (e) {
      const apiError = e as ApiError;
      setError(apiError.message);
      setErrors(apiError.fieldErrors);
    }
  }

  const text = (field: keyof typeof form, label: string, type = "text") => (
    <label className={styles.formField}>
      <span>{label}</span>
      <input
        type={type}
        step={field === "rating" ? "0.1" : undefined}
        value={form[field] as string}
        onChange={(e) => set(field, e.target.value)}
      />
      {errors[field] && <em>{errors[field]}</em>}
    </label>
  );

  return (
    <form className={styles.productForm} onSubmit={handleSubmit}>
      <h3>{product ? `Товар #${product.id}` : "Новый товар"}</h3>
      <div className={styles.formGrid}>
        <label className={styles.formField}>
          <span>Категория</span>
          <select value={form.categorySlug} onChange={(e) => set("categorySlug", e.target.value)}>
            {MODE_ORDER.map((mode) => (
              <optgroup key={mode} label={MODES[mode].label}>
                {MODES[mode].categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {text("name", "Название")}
        {text("emoji", "Эмодзи")}
        {text("tileColor", "Цвет плитки", "color")}
        {text("price", "Цена, ₸", "number")}
        {text("oldPrice", "Старая цена, ₸", "number")}
        {text("unit", "Фасовка")}
        {text("rating", "Рейтинг", "number")}
        {text("country", "Страна")}
      </div>
      <div className={styles.checks}>
        {(
          [
            ["isFromKazakhstan", "Сделано в Казахстане"],
            ["isSpecial", "Особая подборка"],
            ["isActive", "В продаже"],
          ] as const
        ).map(([field, label]) => (
          <label key={field}>
            <input type="checkbox" checked={form[field]} onChange={(e) => set(field, e.target.checked)} /> {label}
          </label>
        ))}
      </div>
      {error && <div className={styles.error}>{error}</div>}
      <div className={styles.formButtons}>
        <button type="submit" className={styles.primarySmall}>
          {product ? "Сохранить" : "Добавить"}
        </button>
        <button type="button" className={styles.linkButton} onClick={onCancel}>
          Отмена
        </button>
      </div>
    </form>
  );
}
