import type { Metadata } from "next";
import Link from "next/link";
import { FeedbackButton } from "@/components/feedback/FeedbackButton";
import { DELIVERY_PRICE, FREE_DELIVERY_THRESHOLD, MIN_AGE } from "@/config/shop";
import { formatPrice } from "@/lib/format";
import styles from "@/styles/ui/InfoPage.module.css";

// /delivery — условия доставки и оплаты.
// Lab 7, P5: участники нажимали «Доставка и оплата» в подвале, а ссылка никуда не вела.

export const metadata: Metadata = { title: "Доставка и оплата — Баклажан Маркет" };

const FACTS = [
  { icon: "🚚", title: `Бесплатно от ${formatPrice(FREE_DELIVERY_THRESHOLD)}`, text: `Если заказ меньше — доставка ${formatPrice(DELIVERY_PRICE)}.` },
  { icon: "🕗", title: "Ежедневно 8:00 – 23:00", text: "Привозим в течение 2 часов после подтверждения заказа по Алматы." },
  { icon: "📞", title: "Звонок перед доставкой", text: "Курьер позвонит по номеру из заказа. Пока заказ не подтверждён, его можно отменить на сайте." },
  { icon: "💳", title: "Оплата при получении", text: "Наличными или картой курьеру. Онлайн-оплату на сайте добавим позже." },
  { icon: "🔞", title: `Товары ${MIN_AGE}+`, text: `Алкоголь и табак продаются только с ${MIN_AGE} лет — курьер проверит удостоверение личности.` },
  { icon: "♻️", title: "Возврат", text: "Если товар не понравился или испорчен — сообщите курьеру или по телефону, заменим или вернём деньги." },
];

export default function DeliveryPage() {
  return (
    <main className={styles.page}>
      <Link href="/" className={styles.back}>
        ← Вернуться в магазин
      </Link>
      <h1 className={styles.title}>Доставка и оплата</h1>
      <div className={styles.grid}>
        {FACTS.map((fact) => (
          <section key={fact.title} className={styles.card}>
            <div className={styles.icon}>{fact.icon}</div>
            <h2>{fact.title}</h2>
            <p>{fact.text}</p>
          </section>
        ))}
      </div>
      <p className={styles.contact}>
        Остались вопросы? Позвоните <a href="tel:+77767237799">+7 776 723 7799</a> или{" "}
        <FeedbackButton className={styles.inlineButton} />
      </p>
    </main>
  );
}
