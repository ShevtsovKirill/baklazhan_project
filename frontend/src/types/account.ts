// Типы ответов API аккаунта покупателя (/api/account)

export interface Customer {
  id: number;
  email: string;
  name: string;
  phone: string | null;
}

export interface CustomerSession {
  customer: Customer;
  csrfToken: string;
}

/** Покупатель в админке (/api/admin/customers) */
export interface AdminCustomer extends Customer {
  isActive: boolean;
  createdAt: string;
  ordersCount: number;
  ordersTotal: number;
}
