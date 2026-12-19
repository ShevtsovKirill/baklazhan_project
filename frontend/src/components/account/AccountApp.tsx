"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import styles from "@/styles/account/Account.module.css";
import type { CustomerSession } from "@/types/account";
import { AuthForm } from "./AuthForm";
import { MyOrders } from "./MyOrders";
import { ProfileForm } from "./ProfileForm";

// Личный кабинет. Вход и регистрация ставят httpOnly-cookie сессии (JavaScript её не видит)
// и возвращают CSRF-токен — он нужен для изменяющих запросов: профиль, отмена заказа, выход.

export function AccountApp() {
  const [session, setSession] = useState<CustomerSession | null>(null);
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    api<CustomerSession>("/account/me")
      .then(setSession)
      .catch(() => setSession(null))
      .finally(() => setIsChecking(false));
  }, []);

  async function logout() {
    await api("/account/logout", { method: "POST", csrfToken: session?.csrfToken }).catch(() => {});
    setSession(null);
  }

  return (
    <main className={styles.page}>
      <Link href="/" className={styles.back}>
        ← Вернуться в магазин
      </Link>

      {isChecking && <p className={styles.muted}>Загрузка…</p>}

      {!isChecking && !session && <AuthForm onLogin={setSession} />}

      {session && (
        <>
          <div className={styles.titleRow}>
            <h1 className={styles.title}>Здравствуйте, {session.customer.name}!</h1>
            <button type="button" className={styles.linkButton} onClick={logout}>
              Выйти
            </button>
          </div>
          <div className={styles.layout}>
            <ProfileForm session={session} onChange={(customer) => setSession({ ...session, customer })} />
            <MyOrders csrfToken={session.csrfToken} />
          </div>
        </>
      )}
    </main>
  );
}
