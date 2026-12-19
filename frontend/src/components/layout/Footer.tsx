import Link from "next/link";
import { FeedbackButton } from "@/components/feedback/FeedbackButton";
import { getMode } from "@/lib/catalog";
import styles from "@/styles/layout/Footer.module.css";
import type { ModeId } from "@/types/catalog";
import { Logo } from "./Logo";

/**
 * Колонки ссылок в подвале. Раньше все ссылки вели на «#» (Lab 7, P5) —
 * теперь у каждой есть настоящий адрес, а текст без ссылки показывается обычным текстом.
 */
const FOOTER_COLUMNS: { title: string; links: { text: string; href?: string }[] }[] = [
  { title: "Покупателям", links: [{ text: "Доставка и оплата", href: "/delivery" }] },
  { title: "Компания", links: [{ text: "Поставщикам", href: "mailto:partners@baklazhan.kz" }] },
  {
    title: "Контакты",
    links: [{ text: "+7 776 723 7799", href: "tel:+77767237799" }, { text: "Алматы, ежедневно" }, { text: "8:00 – 23:00" }],
  },
];

/** Подвал: логотип с описанием режима, ссылки, © и слоган */
export function Footer({ mode }: { mode: ModeId }) {
  const { footerText, footerSlogan } = getMode(mode);

  return (
    <footer className={styles.footer}>
      <div className={styles.columns}>
        <div>
          <Logo />
          <p className={styles.about}>{footerText}</p>
        </div>

        {FOOTER_COLUMNS.map((column) => (
          <div key={column.title}>
            <h4 className={styles.heading}>{column.title}</h4>
            {column.links.map((link) =>
              link.href?.startsWith("/") ? (
                <Link key={link.text} href={link.href} className={styles.link}>
                  {link.text}
                </Link>
              ) : link.href ? (
                <a key={link.text} href={link.href} className={styles.link}>
                  {link.text}
                </a>
              ) : (
                <span key={link.text} className={styles.text}>
                  {link.text}
                </span>
              ),
            )}
            {column.title === "Покупателям" && <FeedbackButton className={styles.feedbackButton} />}
          </div>
        ))}
      </div>

      <div className={styles.bottom}>
        <span>© 2026 баклажан.kz</span>
        <span>{footerSlogan}</span>
      </div>
    </footer>
  );
}
