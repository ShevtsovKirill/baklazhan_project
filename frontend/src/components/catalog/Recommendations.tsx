"use client";

import { useEffect, useState } from "react";
import { useProducts } from "@/context/ProductsContext";
import { cn } from "@/lib/classNames";
import { fetchRecommendation, ORDERS_CHANGED_EVENT, type Recommendation } from "@/lib/recommendations";
import { cartStore } from "@/lib/storage";
import styles from "@/styles/catalog/CatalogSection.module.css";
import type { ModeId, Product } from "@/types/catalog";
import { ProductGrid } from "./ProductGrid";

/**
 * Блок «Подобрали для вас» над каталогом. Товары выбирает сервис рекомендаций
 * (recommendations/rules.py) по истории покупок и текущей корзине. Обновляется при смене режима
 * и после заказа — не на каждый клик «в корзину», чтобы карточки не прыгали под курсором.
 */
export function Recommendations({ mode }: { mode: ModeId }) {
  const { getProductById } = useProducts();
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);

  useEffect(() => {
    let controller = new AbortController();

    const load = () => {
      controller.abort();
      controller = new AbortController();
      const cartIds = Object.keys(cartStore.get()).map(Number);
      fetchRecommendation(mode, cartIds, controller.signal).then((result) => {
        if (!controller.signal.aborted) setRecommendation(result);
      });
    };

    load();
    window.addEventListener(ORDERS_CHANGED_EVENT, load);
    return () => {
      controller.abort();
      window.removeEventListener(ORDERS_CHANGED_EVENT, load);
    };
  }, [mode]);

  const products = (recommendation?.product_ids ?? [])
    .map(getProductById)
    .filter((product): product is Product => product !== undefined);
  if (!recommendation || products.length === 0) return null;

  return (
    <div className={cn(styles.section, styles.framed)}>
      <div className={styles.header}>
        <h2 className={styles.title}>✨ {recommendation.title}</h2>
      </div>
      <p className={styles.text}>{recommendation.reason}</p>
      <ProductGrid products={products} isAdultMode={mode === "adult"} />
    </div>
  );
}
