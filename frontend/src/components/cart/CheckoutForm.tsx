"use client";

import { useState, type FormEvent } from "react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useAgeVerification } from "@/context/AgeVerificationContext";
import { useCart } from "@/context/CartContext";
import { useProducts } from "@/context/ProductsContext";
import { ApiError, api } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { cartStore, customerStore, lastOrderStore } from "@/lib/storage";
import styles from "@/styles/cart/Checkout.module.css";
import type { OrderResponse } from "@/types/order";

interface CheckoutFormProps {
  onBack: () => void;
  onSuccess: (order: OrderResponse["order"]) => void;
}

/** Шаг 2 корзины: контакты и адрес → POST /api/orders */
export function CheckoutForm({ onBack, onSuccess }: CheckoutFormProps) {
  const { lines, totals, clear } = useCart();
  const { reload } = useProducts();
  const { resetVerification, openGate } = useAgeVerification();

  // контакты из прошлого заказа подставляются сами (Lab 7, P4: «каждый раз вводить адрес заново»)
  const [form, setForm] = useState(() => ({ name: "", phone: "", address: "", ...customerStore.get(), comment: "" }));
  const [remember, setRemember] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);

  const update = (field: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [field]: e.target.value }));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSending(true);
    setError("");
    setFieldErrors({});

    try {
      const { order, accessToken } = await api<OrderResponse>("/orders", {
        method: "POST",
        body: {
          items: lines.map((line) => ({ productId: line.product.id, quantity: line.quantity })),
          customer: { name: form.name, phone: form.phone, address: form.address },
          ...(form.comment.trim() && { comment: form.comment }),
        },
      });
      lastOrderStore.set({ id: order.id, number: order.number, accessToken });
      customerStore.set(remember ? { name: form.name, phone: form.phone, address: form.address } : null);
      clear();
      onSuccess(order);
    } catch (e) {
      const apiError = e as ApiError;
      setError(apiError.message);
      setFieldErrors(apiError.fieldErrors);

      if (apiError.code === "AGE_VERIFICATION_REQUIRED") {
        // сервер не признал подтверждение возраста — просим подтвердить ещё раз
        resetVerification();
        openGate();
      }
      if (apiError.code === "PRODUCT_UNAVAILABLE") {
        // убираем из корзины товары, которых уже нет, и обновляем каталог
        const ids = (apiError.details as { productIds?: number[] })?.productIds ?? [];
        const next = { ...cartStore.get() };
        ids.forEach((id) => delete next[id]);
        cartStore.set(next);
        reload();
      }
    } finally {
      setIsSending(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <button type="button" className={styles.back} onClick={onBack}>
        ← Назад к корзине
      </button>

      <Field label="Имя" error={fieldErrors["customer.name"]}>
        <input value={form.name} onChange={update("name")} autoComplete="name" maxLength={60} required />
      </Field>
      <Field label="Телефон" error={fieldErrors["customer.phone"]}>
        <input
          value={form.phone}
          onChange={update("phone")}
          type="tel"
          autoComplete="tel"
          placeholder="+7 777 123 45 67"
          maxLength={20}
          required
        />
        <span className={styles.hint}>Например: +7 777 123 45 67, 8 777 123 45 67 или 777 123 45 67</span>
      </Field>
      <Field label="Адрес доставки" error={fieldErrors["customer.address"]}>
        <input
          value={form.address}
          onChange={update("address")}
          autoComplete="street-address"
          placeholder="Алматы, улица, дом, квартира"
          maxLength={200}
          required
        />
      </Field>
      <Field label="Комментарий курьеру" error={fieldErrors.comment}>
        <textarea value={form.comment} onChange={update("comment")} rows={2} maxLength={500} />
      </Field>

      <label className={styles.remember}>
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        Запомнить имя, телефон и адрес на этом устройстве
      </label>

      {error && <div className={styles.error}>{error}</div>}

      <PrimaryButton type="submit" disabled={isSending}>
        {isSending ? "Отправляем…" : `Подтвердить заказ на ${formatPrice(totals.total)}`}
      </PrimaryButton>
    </form>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className={styles.field}>
      <span className={styles.label}>{label}</span>
      {children}
      {error && <span className={styles.fieldError}>{error}</span>}
    </label>
  );
}
