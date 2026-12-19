// Клиент REST API бэкенда.
// Запросы идут на тот же адрес, что и сайт (/api/...), а Next.js пересылает их
// на сервер API (см. rewrites в next.config.ts). Поэтому cookie работают без CORS.

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    /** HTTP-код; 0 — сервер недоступен */
    public status: number,
    public code: string,
    message: string,
    public details?: ApiErrorDetail[] | Record<string, unknown>,
  ) {
    super(message);
  }

  /** Ошибки по полям формы: { "customer.phone": "Телефон в формате…" } */
  get fieldErrors(): Record<string, string> {
    if (!Array.isArray(this.details)) return {};
    return Object.fromEntries(this.details.map((d) => [d.field, d.message]));
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** CSRF-токен администратора — для изменяющих запросов админки */
  csrfToken?: string;
  /** Токен доступа к своему заказу */
  orderToken?: string;
  signal?: AbortSignal;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.csrfToken) headers["X-CSRF-Token"] = options.csrfToken;
  if (options.orderToken) headers["X-Order-Token"] = options.orderToken;

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: "same-origin",
      cache: "no-store",
      signal: options.signal,
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new ApiError(0, "NETWORK_ERROR", "Сервер недоступен. Проверьте, что API запущен.");
  }

  if (response.status === 204) return undefined as T;

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    // прокси Next.js отвечает 500 без JSON, если сервер API выключен
    if (!data?.error) throw new ApiError(0, "NETWORK_ERROR", "Сервер недоступен. Проверьте, что API запущен.");
    throw new ApiError(response.status, data.error.code, data.error.message, data.error.details);
  }
  return data as T;
}
