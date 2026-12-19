import type { CartItems, ModeId } from "@/types/catalog";
import { createPersistentStore } from "./persistentStore";

// Связь с сервисом рекомендаций (папка recommendations/, Python + FastAPI).
// Браузер ходит на /api/reco/* этого же сайта, а Next.js пересылает запросы
// на сервис (см. next.config.ts). Если сервис не запущен — блок «Подобрали для вас»
// просто не появляется, а магазин работает как обычно.

/** Событие «заказ сохранён» — блок рекомендаций перезагружается */
export const ORDERS_CHANGED_EVENT = "baklazhan:orders-changed";

/** Анонимный id посетителя: по нему сервис хранит историю покупок */
const visitorIdStore = createPersistentStore<string>("baklazhan:user-id", "");

function getVisitorId(): string {
  let id = visitorIdStore.get();
  if (!id) {
    id = crypto.randomUUID();
    visitorIdStore.set(id);
  }
  return id;
}

export interface Recommendation {
  title: string;
  reason: string;
  rule: string | null;
  product_ids: number[];
}

/** После оформления заказа: передаём состав в историю покупок */
export async function rememberPurchase(items: CartItems): Promise<void> {
  if (Object.keys(items).length === 0) return;
  try {
    await fetch("/api/reco/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: getVisitorId(), items }),
    });
    window.dispatchEvent(new Event(ORDERS_CHANGED_EVENT));
  } catch {
    // сервис недоступен — заказ уже оформлен в основном API, ничего страшного
  }
}

export async function fetchRecommendation(
  mode: ModeId,
  cartIds: number[],
  signal?: AbortSignal,
): Promise<Recommendation | null> {
  const params = new URLSearchParams({ user_id: getVisitorId(), mode, cart: cartIds.join(",") });
  try {
    const response = await fetch(`/api/reco/recommendations?${params}`, { signal });
    return response.ok ? ((await response.json()) as Recommendation) : null;
  } catch {
    return null;
  }
}
