"use client";

import { useState } from "react";
import { useCatalogFilters } from "@/context/CatalogFiltersContext";
import { cn } from "@/lib/classNames";
import styles from "@/styles/filters/FiltersSidebar.module.css";
import type { ModeId } from "@/types/catalog";
import { CollectionsFilter } from "./CollectionsFilter";
import { CountryFilter } from "./CountryFilter";
import { PriceFilter } from "./PriceFilter";

/**
 * Левая колонка с фильтрами.
 * На телефоне и планшете раньше фильтров не было вовсе (Lab 7, P3: 5 из 7 участников
 * с телефона их искали) — теперь они открываются кнопкой «Фильтры».
 */
export function FiltersSidebar({ mode }: { mode: ModeId }) {
  const [isOpen, setIsOpen] = useState(false);
  const { filters, priceRange } = useCatalogFilters();

  // сколько фильтров включено — показываем на кнопке
  const active = [
    filters.maxPrice < priceRange.max,
    filters.onlyDiscounted,
    filters.onlyFromKazakhstan,
    filters.onlySpecial,
    filters.country !== "",
  ].filter(Boolean).length;

  return (
    <div>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={isOpen}
        aria-controls="filters-panel"
        onClick={() => setIsOpen((open) => !open)}
      >
        ⚙️ Фильтры{active > 0 && <span className={styles.badge}>{active}</span>}
        <span className={styles.chevron}>{isOpen ? "▲" : "▼"}</span>
      </button>

      <aside id="filters-panel" className={cn(styles.sidebar, isOpen && styles.open)}>
        <PriceFilter />
        <CollectionsFilter mode={mode} />
        <CountryFilter mode={mode} />
      </aside>
    </div>
  );
}
