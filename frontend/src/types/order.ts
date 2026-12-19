// Типы ответов API заказов

export type OrderStatus = "new" | "confirmed" | "delivering" | "completed" | "cancelled";

export interface Order {
  id: string;
  number: number;
  status: OrderStatus;
  customer: { name: string; phone: string; address: string };
  comment: string | null;
  subtotal: number;
  delivery: number;
  total: number;
  hasAgeRestricted: boolean;
  createdAt: string;
  items?: { productId: number | null; name: string; price: number; quantity: number; sum: number }[];
  itemsCount?: number;
}

export interface OrderResponse {
  order: Order;
  accessToken: string;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: "Новый",
  confirmed: "Подтверждён",
  delivering: "В пути",
  completed: "Доставлен",
  cancelled: "Отменён",
};
