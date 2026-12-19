"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { cn } from "@/lib/classNames";
import styles from "@/styles/admin/Admin.module.css";
import { CustomersTab } from "./CustomersTab";
import { FeedbackTab } from "./FeedbackTab";
import { LoginForm } from "./LoginForm";
import { OrdersTab } from "./OrdersTab";
import { ProductsTab } from "./ProductsTab";
import { StatsBar } from "./StatsBar";

// Панель администратора: /admin
// Вход по логину и паролю → сервер ставит httpOnly-cookie сессии и выдаёт CSRF-токен.
// Токен передаётся во все изменяющие запросы (заголовок X-CSRF-Token).

export interface AdminSession {
  user: { id: number; username: string };
  csrfToken: string;
}

/** Обёртка над api() для вкладок: подставляет CSRF-токен и выходит при истёкшей сессии */
export type AdminApi = <T>(path: string, options?: Parameters<typeof api>[1]) => Promise<T>;

const TABS = [
  { id: "orders", title: "📦 Заказы" },
  { id: "products", title: "🛒 Товары" },
  { id: "customers", title: "👥 Покупатели" },
  { id: "feedback", title: "💬 Отзывы" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function AdminApp() {
  const [session, setSession] = useState<AdminSession | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const [tab, setTab] = useState<TabId>("orders");
  const [statsVersion, setStatsVersion] = useState(0);

  useEffect(() => {
    api<AdminSession>("/auth/me")
      .then(setSession)
      .catch(() => setSession(null))
      .finally(() => setIsChecking(false));
  }, []);

  const adminApi: AdminApi = useCallback(
    async (path, options = {}) => {
      try {
        const result = await api(`/admin${path}`, { ...options, csrfToken: session?.csrfToken });
        if (options.method && options.method !== "GET") setStatsVersion((v) => v + 1);
        return result as never;
      } catch (e) {
        if ((e as ApiError).status === 401) setSession(null); // сессия истекла
        throw e;
      }
    },
    [session],
  );

  async function logout() {
    await api("/auth/logout", { method: "POST", csrfToken: session?.csrfToken }).catch(() => {});
    setSession(null);
  }

  if (isChecking) return <div className={styles.center}>Загрузка…</div>;
  if (!session) return <LoginForm onLogin={setSession} />;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.brand}>🍆 Баклажан · админка</div>
        <nav className={styles.tabs}>
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={cn(styles.tab, tab === t.id && styles.tabActive)}
              onClick={() => setTab(t.id)}
            >
              {t.title}
            </button>
          ))}
        </nav>
        <div className={styles.user}>
          <Link href="/">На сайт</Link>
          <span>{session.user.username}</span>
          <button type="button" className={styles.linkButton} onClick={logout}>
            Выйти
          </button>
        </div>
      </header>

      <main className={styles.main}>
        <StatsBar adminApi={adminApi} version={statsVersion} />
        {tab === "orders" && <OrdersTab adminApi={adminApi} />}
        {tab === "products" && <ProductsTab adminApi={adminApi} />}
        {tab === "customers" && <CustomersTab adminApi={adminApi} />}
        {tab === "feedback" && <FeedbackTab adminApi={adminApi} />}
      </main>
    </div>
  );
}
