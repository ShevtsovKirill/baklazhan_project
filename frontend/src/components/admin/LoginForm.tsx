"use client";

import { useState, type FormEvent } from "react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { ApiError, api } from "@/lib/api";
import styles from "@/styles/admin/Admin.module.css";
import type { AdminSession } from "./AdminApp";

/** Вход администратора (POST /api/auth/login) */
export function LoginForm({ onLogin }: { onLogin: (session: AdminSession) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSending(true);
    setError("");
    try {
      onLogin(await api<AdminSession>("/auth/login", { method: "POST", body: { username, password } }));
    } catch (e) {
      setError((e as ApiError).message);
      setPassword("");
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className={styles.center}>
      <form className={styles.loginCard} onSubmit={handleSubmit}>
        <div className={styles.loginIcon}>🍆</div>
        <h1 className={styles.loginTitle}>Вход для сотрудников</h1>
        <label className={styles.formField}>
          <span>Логин</span>
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
        </label>
        <label className={styles.formField}>
          <span>Пароль</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {error && <div className={styles.error}>{error}</div>}
        <PrimaryButton type="submit" disabled={isSending}>
          {isSending ? "Проверяем…" : "Войти"}
        </PrimaryButton>
      </form>
    </div>
  );
}
