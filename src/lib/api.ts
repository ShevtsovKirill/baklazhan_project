import type { CartItems, ModeId } from "@/types/catalog";
import { createPersistentStore } from "./persistentStore";

// Связь с Python-бэкендом рекомендаций (папка backend/).
// Запросы идут на /api/* этого же сайта, а Next.js проксирует их на бэкенд (см. next.config.ts).
// Если бэкенд не запущен — сайт работает как раньше, блок «Подобрали для вас» просто не появляется.

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

/** Событие «заказ сохранён» — блок рекомендаций перезагружается */
export const ORDERS_CHANGED_EVENT = "baklazhan:orders-changed";

/** Анонимный id посетителя: по нему бэкенд хранит историю покупок */
const userIdStore = createPersistentStore<string>("baklazhan:user-id", "");

export function getUserId(): string {
  let id = userIdStore.get();
  if (!id) {
    id = crypto.randomUUID();
    userIdStore.set(id);
  }
  return id;
}

export interface Recommendation {
  title: string;
  reason: string;
  rule: string | null;
  product_ids: number[];
}

export async function sendOrder(items: CartItems): Promise<void> {
  if (Object.keys(items).length === 0) return;
  try {
    await fetch(`${API_URL}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: getUserId(), items }),
    });
    window.dispatchEvent(new Event(ORDERS_CHANGED_EVENT));
  } catch {
    // бэкенд недоступен — заказ всё равно «оформлен» на витрине
  }
}

export async function fetchRecommendation(
  mode: ModeId,
  cartIds: number[],
  signal?: AbortSignal,
): Promise<Recommendation | null> {
  const params = new URLSearchParams({ user_id: getUserId(), mode, cart: cartIds.join(",") });
  try {
    const response = await fetch(`${API_URL}/api/recommendations?${params}`, { signal });
    return response.ok ? ((await response.json()) as Recommendation) : null;
  } catch {
    return null;
  }
}
