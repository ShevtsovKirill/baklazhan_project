"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { MODES, MODE_ORDER } from "@/data/modes";
import { api } from "@/lib/api";
import { ageVerifiedStore } from "@/lib/storage";
import type { ModeId, Product } from "@/types/catalog";
import { useAgeVerification } from "./AgeVerificationContext";

// Товары каталога из базы данных (GET /api/products).
// Пока ответ не пришёл — или если сервер выключен — показываются встроенные товары
// из src/data (офлайн-режим), так что сайт не ломается без бэкенда.

export type ProductsSource = "loading" | "api" | "offline";

interface ProductsContextValue {
  products: Product[];
  source: ProductsSource;
  getModeProducts: (mode: ModeId) => Product[];
  getProductById: (id: number) => Product | undefined;
  reload: () => void;
}

const ProductsContext = createContext<ProductsContextValue | null>(null);

const BUILT_IN_PRODUCTS: Product[] = MODE_ORDER.flatMap((mode) => MODES[mode].products);

/** slug категории → режим (категории общие для фронтенда и базы) */
const MODE_BY_CATEGORY = new Map(
  MODE_ORDER.flatMap((mode) => MODES[mode].categories.map((category) => [category.slug, mode] as const)),
);

export function ProductsProvider({ children }: { children: ReactNode }) {
  const { isVerified, isLoaded } = useAgeVerification();
  const [products, setProducts] = useState<Product[]>(BUILT_IN_PRODUCTS);
  const [source, setSource] = useState<ProductsSource>("loading");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!isLoaded) return;
    const controller = new AbortController();

    api<{ products: Product[] }>("/products", { signal: controller.signal })
      .then(async ({ products: fromApi }) => {
        setProducts(fromApi);
        setSource("api");

        // в браузере записано «возраст подтверждён», а сервер так не считает
        // (cookie истекла или значение подделали в localStorage) — просим подтвердить заново
        if (isVerified) {
          const { verified } = await api<{ verified: boolean }>("/age/status");
          if (!verified) ageVerifiedStore.set(false);
        }
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        setProducts(BUILT_IN_PRODUCTS);
        setSource("offline");
      });

    return () => controller.abort();
  }, [isLoaded, isVerified, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  const value = useMemo(() => {
    const byId = new Map(products.map((product) => [product.id, product]));
    const byMode = new Map<ModeId, Product[]>(MODE_ORDER.map((mode) => [mode, []]));
    for (const product of products) {
      const mode = MODE_BY_CATEGORY.get(product.category);
      if (mode) byMode.get(mode)!.push(product);
    }
    return {
      products,
      source,
      getModeProducts: (mode: ModeId) => byMode.get(mode) ?? [],
      getProductById: (id: number) => byId.get(id),
      reload,
    };
  }, [products, source, reload]);

  return <ProductsContext.Provider value={value}>{children}</ProductsContext.Provider>;
}

export function useProducts(): ProductsContextValue {
  const context = useContext(ProductsContext);
  if (!context) throw new Error("useProducts нужно вызывать внутри <ProductsProvider>");
  return context;
}
