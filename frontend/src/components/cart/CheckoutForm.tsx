"use client";

import { useEffect, useState, type FormEvent } from "react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useAgeVerification } from "@/context/AgeVerificationContext";
import { useCart } from "@/context/CartContext";
import { useProducts } from "@/context/ProductsContext";
import { ApiError, api } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { checkAddress, checkName, checkPhone, collectErrors } from "@/lib/validation";
import { rememberPurchase } from "@/lib/recommendations";
import { cartStore, customerStore, lastOrderStore } from "@/lib/storage";
import styles from "@/styles/cart/Checkout.module.css";
import type { CustomerSession } from "@/types/account";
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

  const [account, setAccount] = useState<CustomerSession["customer"] | null>(null);

  // вошедшему покупателю подставляем имя и телефон из профиля, а заказ попадёт в «Мои заказы»
  useEffect(() => {
    api<CustomerSession>("/account/me")
      .then(({ customer }) => {
        setAccount(customer);
        setForm((current) => ({
          ...current,
          name: current.name || customer.name,
          phone: current.phone || customer.phone || "",
        }));
      })
      .catch(() => setAccount(null));
  }, []);

  const update = (field: keyof typeof form) => (e: { target: { value: string } }) => {
    setForm((current) => ({ ...current, [field]: e.target.value }));
    setFieldErrors((current) => ({ ...current, [`customer.${field}`]: "" }));
  };

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");

    // проверка в браузере: покупатель сразу видит, что исправить (сервер проверит ещё раз)
    const errors = collectErrors({
      "customer.name": checkName(form.name),
      "customer.phone": checkPhone(form.phone),
      "customer.address": checkAddress(form.address),
      comment: form.comment.length > 500 ? "Максимум 500 символов" : undefined,
    });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSending(true);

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
      // история покупок для «Подобрали для вас» (если сервис рекомендаций выключен — ничего не случится)
      void rememberPurchase(Object.fromEntries(lines.map((line) => [line.product.id, line.quantity])));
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

      {account && <p className={styles.hint}>Заказ сохранится в «Моих заказах» ({account.email})</p>}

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
