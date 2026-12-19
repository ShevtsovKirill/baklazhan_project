"use client";

import { useRouter } from "next/navigation";
import { useAgeVerification } from "@/context/AgeVerificationContext";
import { useCatalogFilters } from "@/context/CatalogFiltersContext";
import { useProducts } from "@/context/ProductsContext";
import { MODES, MODE_ORDER } from "@/data/modes";
import { modePath } from "@/lib/routes";
import { handOffSearch } from "@/lib/searchHandoff";
import styles from "@/styles/catalog/EmptyState.module.css";
import type { ModeId } from "@/types/catalog";

/**
 * Заглушка «Ничего не найдено».
 * Если в поиске что-то введено, проверяем остальные режимы и предлагаем перейти туда
 * (Lab 7: 7 из 12 участников не нашли колу, находясь в «Полезном»).
 */
export function EmptyState({ icon, mode }: { icon: string; mode: ModeId }) {
  const router = useRouter();
  const { filters } = useCatalogFilters();
  const { getModeProducts } = useProducts();
  const { isVerified, openGate } = useAgeVerification();
  const search = filters.search.trim().toLowerCase();

  const elsewhere = search
    ? MODE_ORDER.filter((other) => other !== mode)
        .map((other) => ({
          mode: other,
          count: getModeProducts(other).filter((p) => p.name.toLowerCase().includes(search)).length,
        }))
        .filter((found) => found.count > 0 && (found.mode !== "adult" || isVerified))
    : [];

  function go(target: ModeId) {
    if (target === "adult" && !isVerified) return openGate();
    handOffSearch(filters.search);
    router.push(modePath(target));
  }

  return (
    <div className={styles.empty}>
      <div className={styles.icon}>{icon}</div>
      {search ? <>В режиме «{MODES[mode].label}» по запросу «{filters.search.trim()}» ничего нет.</> : "Ничего не найдено. Попробуйте изменить фильтры."}

      {elsewhere.length > 0 && (
        <div className={styles.elsewhere}>
          <div className={styles.elsewhereTitle}>Нашлось в других режимах:</div>
          {elsewhere.map((found) => (
            <button key={found.mode} type="button" className={styles.elsewhereButton} onClick={() => go(found.mode)}>
              {MODES[found.mode].switchIcon} {MODES[found.mode].label} — {found.count} {plural(found.count)} →
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function plural(n: number) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "товар";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "товара";
  return "товаров";
}
