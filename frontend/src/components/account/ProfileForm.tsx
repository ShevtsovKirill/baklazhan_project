"use client";

import { useState, type FormEvent } from "react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { ApiError, api } from "@/lib/api";
import { checkName, checkPhone, collectErrors, normalizePhone, type FieldErrors } from "@/lib/validation";
import styles from "@/styles/account/Account.module.css";
import type { Customer, CustomerSession } from "@/types/account";
import { Field } from "./AuthForm";

/** Профиль: имя и телефон (подставляются в форму заказа). E-mail меняет только поддержка */
export function ProfileForm({ session, onChange }: { session: CustomerSession; onChange: (c: Customer) => void }) {
  const [form, setForm] = useState({ name: session.customer.name, phone: session.customer.phone ?? "" });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    const errors = collectErrors({ name: checkName(form.name), phone: checkPhone(form.phone, { optional: true }) });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSending(true);
    try {
      const { customer } = await api<{ customer: Customer }>("/account/me", {
        method: "PATCH",
        csrfToken: session.csrfToken,
        body: { name: form.name, phone: form.phone.trim() ? normalizePhone(form.phone) : "" },
      });
      onChange(customer);
      setMessage("Сохранено");
    } catch (e) {
      setMessage((e as ApiError).message);
      setFieldErrors((e as ApiError).fieldErrors);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <form className={styles.card} onSubmit={handleSubmit} noValidate>
      <h2 className={styles.cardTitle}>Мои данные</h2>
      <p className={styles.muted}>{session.customer.email}</p>
      <Field label="Имя" error={fieldErrors.name}>
        <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={60} />
      </Field>
      <Field label="Телефон" error={fieldErrors.phone}>
        <input
          type="tel"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
          placeholder="+7 777 123 45 67"
          maxLength={20}
        />
      </Field>
      {message && <p className={styles.muted}>{message}</p>}
      <PrimaryButton type="submit" disabled={isSending}>
        {isSending ? "Сохраняем…" : "Сохранить"}
      </PrimaryButton>
    </form>
  );
}
