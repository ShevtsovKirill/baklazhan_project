"use client";

import { useState, type FormEvent } from "react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { ApiError, api } from "@/lib/api";
import { cn } from "@/lib/classNames";
import {
  checkEmail,
  checkName,
  checkPassword,
  checkPhone,
  collectErrors,
  normalizePhone,
  type FieldErrors,
} from "@/lib/validation";
import styles from "@/styles/account/Account.module.css";
import type { CustomerSession } from "@/types/account";

type Mode = "login" | "register";

/** Вход и регистрация покупателя. Поля проверяются в браузере, потом ещё раз на сервере */
export function AuthForm({ onLogin }: { onLogin: (session: CustomerSession) => void }) {
  const [mode, setMode] = useState<Mode>("login");
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", password2: "" });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);

  const update = (field: keyof typeof form) => (e: { target: { value: string } }) => {
    setForm((current) => ({ ...current, [field]: e.target.value }));
    setFieldErrors((current) => ({ ...current, [field]: "" }));
  };

  function switchMode(next: Mode) {
    setMode(next);
    setError("");
    setFieldErrors({});
  }

  function validate(): FieldErrors {
    if (mode === "login") {
      return collectErrors({
        email: checkEmail(form.email),
        password: form.password ? undefined : "Введите пароль",
      });
    }
    return collectErrors({
      name: checkName(form.name),
      email: checkEmail(form.email),
      phone: checkPhone(form.phone, { optional: true }),
      password: checkPassword(form.password),
      password2: form.password2 === form.password ? undefined : "Пароли не совпадают",
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSending(true);
    try {
      const body =
        mode === "login"
          ? { email: form.email, password: form.password }
          : {
              name: form.name,
              email: form.email,
              password: form.password,
              ...(form.phone.trim() && { phone: normalizePhone(form.phone) }),
            };
      onLogin(await api<CustomerSession>(`/account/${mode}`, { method: "POST", body }));
    } catch (e) {
      const apiError = e as ApiError;
      setError(apiError.message);
      setFieldErrors(apiError.fieldErrors);
      setForm((current) => ({ ...current, password: "", password2: "" }));
    } finally {
      setIsSending(false);
    }
  }

  const isRegister = mode === "register";

  return (
    <form className={styles.authCard} onSubmit={handleSubmit} noValidate>
      <div className={styles.authIcon}>🍆</div>
      <div className={styles.switch} role="tablist" aria-label="Вход или регистрация">
        <button
          type="button"
          role="tab"
          aria-selected={!isRegister}
          className={cn(styles.switchButton, !isRegister && styles.switchActive)}
          onClick={() => switchMode("login")}
        >
          Вход
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={isRegister}
          className={cn(styles.switchButton, isRegister && styles.switchActive)}
          onClick={() => switchMode("register")}
        >
          Регистрация
        </button>
      </div>
      <p className={styles.muted}>
        {isRegister
          ? "Аккаунт сохраняет ваши заказы: их можно посмотреть и отменить, пока заказ не подтверждён."
          : "Войдите, чтобы видеть свои заказы."}
      </p>

      {isRegister && (
        <Field label="Имя" error={fieldErrors.name}>
          <input value={form.name} onChange={update("name")} autoComplete="name" maxLength={60} />
        </Field>
      )}
      <Field label="E-mail" error={fieldErrors.email}>
        <input type="email" value={form.email} onChange={update("email")} autoComplete="email" maxLength={120} />
      </Field>
      {isRegister && (
        <Field label="Телефон (необязательно)" error={fieldErrors.phone}>
          <input
            type="tel"
            value={form.phone}
            onChange={update("phone")}
            autoComplete="tel"
            placeholder="+7 777 123 45 67"
            maxLength={20}
          />
        </Field>
      )}
      <Field label="Пароль" error={fieldErrors.password}>
        <input
          type="password"
          value={form.password}
          onChange={update("password")}
          autoComplete={isRegister ? "new-password" : "current-password"}
          maxLength={200}
        />
        {isRegister && <span className={styles.hint}>Не короче 8 символов, буквы и цифры</span>}
      </Field>
      {isRegister && (
        <Field label="Пароль ещё раз" error={fieldErrors.password2}>
          <input
            type="password"
            value={form.password2}
            onChange={update("password2")}
            autoComplete="new-password"
            maxLength={200}
          />
        </Field>
      )}

      {error && <div className={styles.error}>{error}</div>}

      <PrimaryButton type="submit" disabled={isSending}>
        {isSending ? "Проверяем…" : isRegister ? "Создать аккаунт" : "Войти"}
      </PrimaryButton>
    </form>
  );
}

export function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className={styles.field}>
      <span className={styles.label}>{label}</span>
      {children}
      {error && <span className={styles.fieldError}>{error}</span>}
    </label>
  );
}
