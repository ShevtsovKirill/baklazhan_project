import type { Metadata } from "next";
import { AccountApp } from "@/components/account/AccountApp";

// /account — личный кабинет покупателя: вход, регистрация, профиль и «Мои заказы».

export const metadata: Metadata = {
  title: "Личный кабинет — Баклажан Маркет",
  robots: { index: false, follow: false },
};

export default function AccountPage() {
  return <AccountApp />;
}
