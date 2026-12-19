"use client";

import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useCart } from "@/context/CartContext";
import { cn } from "@/lib/classNames";
import { FREE_DELIVERY_THRESHOLD } from "@/config/shop";
import { formatPrice } from "@/lib/format";
import styles from "@/styles/cart/CartSummary.module.css";

/** Итог внизу корзины: суммы, доставка и кнопка «Оформить заказ» (переход к форме доставки) */
export function CartSummary({ onCheckout }: { onCheckout: () => void }) {
  const { totals } = useCart();
  const isFreeDelivery = totals.delivery === 0;

  return (
    <div className={styles.summary}>
      <div className={styles.row}>
        <span>Товары</span>
        <span>{formatPrice(totals.subtotal)}</span>
      </div>
      <div className={styles.row}>
        <span>Доставка</span>
        <span>{isFreeDelivery ? "Бесплатно" : formatPrice(totals.delivery)}</span>
      </div>
      <div className={cn(styles.row, styles.total)}>
        <span>Итого</span>
        <span>{formatPrice(totals.total)}</span>
      </div>

      {/* полоска до бесплатной доставки (Lab 7, P2: строку мелким текстом не замечали) */}
      <div className={styles.progress}>
        <div className={styles.deliveryNote}>
          {isFreeDelivery
            ? "🎉 Доставка бесплатно!"
            : `🚚 Ещё ${formatPrice(totals.leftToFreeDelivery)} — и доставка бесплатно`}
        </div>
        <div
          className={styles.progressTrack}
          role="progressbar"
          aria-label="До бесплатной доставки"
          aria-valuemin={0}
          aria-valuemax={FREE_DELIVERY_THRESHOLD}
          aria-valuenow={Math.min(totals.subtotal, FREE_DELIVERY_THRESHOLD)}
        >
          <div
            className={cn(styles.progressFill, isFreeDelivery && styles.progressDone)}
            style={{ width: `${Math.min(100, (totals.subtotal / FREE_DELIVERY_THRESHOLD) * 100)}%` }}
          />
        </div>
      </div>

      {/* напоминание про документ, если в корзине алкоголь или табак */}
      {totals.hasAgeRestricted && (
        <div className={styles.idNote}>🔞 Курьер попросит удостоверение личности при получении</div>
      )}

      <PrimaryButton onClick={onCheckout}>Оформить заказ →</PrimaryButton>
    </div>
  );
}
