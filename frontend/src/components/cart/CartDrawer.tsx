"use client";

import { useState } from "react";
import { useAgeVerification } from "@/context/AgeVerificationContext";
import { useCart } from "@/context/CartContext";
import { useCurrentMode } from "@/hooks/useCurrentMode";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { getMode } from "@/lib/catalog";
import { cn } from "@/lib/classNames";
import styles from "@/styles/cart/CartDrawer.module.css";
import { CartItem } from "./CartItem";
import { CartSummary } from "./CartSummary";
import { CheckoutForm } from "./CheckoutForm";
import { OrderSuccess } from "./OrderSuccess";
import type { Order } from "@/types/order";

type Step = "cart" | "checkout" | "done";

const TITLES: Record<Step, string> = { cart: "Корзина", checkout: "Оформление заказа", done: "Заказ принят" };

/** Корзина, выезжающая справа */
export function CartDrawer() {
  const { lines, isOpen, close: closeDrawer } = useCart();
  const [step, setStep] = useState<Step>("cart");
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);

  // при закрытии корзина возвращается к первому шагу
  function close() {
    closeDrawer();
    if (step === "done") setStep("cart");
  }
  const { isGateOpen } = useAgeVerification();
  const { emptyCart } = getMode(useCurrentMode());

  // Esc закрывает корзину (если поверх неё не открыто окно проверки возраста)
  useEscapeKey(close, isOpen && !isGateOpen);

  return (
    <>
      {/* затемнение: клик по нему закрывает корзину */}
      {isOpen && <div className={styles.overlay} onClick={close} />}

      <aside className={cn(styles.drawer, isOpen && styles.open)} aria-label="Корзина" inert={!isOpen}>
        <div className={styles.header}>
          <h2 className={styles.title}>{TITLES[step]}</h2>
          <button type="button" className={styles.closeButton} onClick={close} aria-label="Закрыть">
            ✕
          </button>
        </div>

        {step === "checkout" && lines.length > 0 && (
          <div className={styles.list}>
            <CheckoutForm
              onBack={() => setStep("cart")}
              onSuccess={(order) => {
                setPlacedOrder(order);
                setStep("done");
              }}
            />
          </div>
        )}

        {step === "done" && placedOrder && (
          <div className={styles.list}>
            <OrderSuccess key={placedOrder.id} initialOrder={placedOrder} onClose={close} />
          </div>
        )}

        {(step === "cart" || (step === "checkout" && lines.length === 0)) && (
        <div className={styles.list}>
          {lines.length > 0 ? (
            lines.map((line) => <CartItem key={line.product.id} line={line} />)
          ) : (
            <div className={styles.empty}>
              <div className={styles.emptyIcon}>{emptyCart.icon}</div>
              {emptyCart.title}
              <br />
              {emptyCart.hint}
            </div>
          )}
        </div>
        )}

        {/* итог показывается, только если корзина не пустая */}
        {step === "cart" && lines.length > 0 && <CartSummary onCheckout={() => setStep("checkout")} />}
      </aside>
    </>
  );
}
