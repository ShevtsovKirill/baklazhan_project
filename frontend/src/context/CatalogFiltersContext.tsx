"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getPriceRange } from "@/lib/catalog";
import { takeHandedOffSearch } from "@/lib/searchHandoff";
import { useProducts } from "./ProductsContext";
import type { CatalogFilters, ModeId } from "@/types/catalog";

// Фильтры каталога: поиск в шапке, цена, галочки, страна и сортировка.
// Провайдер стоит в app/[mode]/layout.tsx с key={mode}: при смене режима
// все фильтры сбрасываются, а при переходе между категориями — сохраняются.

interface CatalogFiltersContextValue {
  filters: CatalogFilters;
  /** Границы ползунка цены для текущего режима */
  priceRange: { min: number; max: number };
  updateFilters: (changes: Partial<CatalogFilters>) => void;
}

const CatalogFiltersContext = createContext<CatalogFiltersContextValue | null>(null);

interface CatalogFiltersProviderProps {
  mode: ModeId;
  children: ReactNode;
}

export function CatalogFiltersProvider({ mode, children }: CatalogFiltersProviderProps) {
  const { getModeProducts } = useProducts();
  const modeProducts = getModeProducts(mode);
  const priceRange = useMemo(
    () => (modeProducts.length ? getPriceRange(modeProducts) : { min: 0, max: 0 }),
    [modeProducts],
  );

  const [filters, setFilters] = useState<CatalogFilters>(() => ({
    search: takeHandedOffSearch(), // запрос, перенесённый из другого режима
    maxPrice: priceRange.max,
    onlyDiscounted: false,
    onlyFromKazakhstan: false,
    onlySpecial: false,
    country: "",
    sort: "recommended",
  }));

  // товары пришли из базы и максимальная цена изменилась: если ползунок стоял
  // на максимуме («без ограничения») — двигаем его к новому максимуму
  const previousMax = useRef(priceRange.max);
  useEffect(() => {
    const oldMax = previousMax.current;
    previousMax.current = priceRange.max;
    if (oldMax === priceRange.max) return;
    setFilters((current) => (current.maxPrice >= oldMax ? { ...current, maxPrice: priceRange.max } : current));
  }, [priceRange.max]);

  const updateFilters = useCallback((changes: Partial<CatalogFilters>) => {
    setFilters((current) => ({ ...current, ...changes }));
  }, []);

  const value = useMemo(() => ({ filters, priceRange, updateFilters }), [filters, priceRange, updateFilters]);

  return <CatalogFiltersContext.Provider value={value}>{children}</CatalogFiltersContext.Provider>;
}

export function useCatalogFilters(): CatalogFiltersContextValue {
  const context = useContext(CatalogFiltersContext);
  if (!context) throw new Error("useCatalogFilters нужно вызывать внутри <CatalogFiltersProvider>");
  return context;
}
