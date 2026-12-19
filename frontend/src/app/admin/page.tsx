import type { Metadata } from "next";
import { AdminApp } from "@/components/admin/AdminApp";

// /admin — панель администратора (вход, товары, заказы, отзывы)

export const metadata: Metadata = {
  title: "Админка — Баклажан Маркет",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return <AdminApp />;
}
