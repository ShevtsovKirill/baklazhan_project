// Проверка форм в браузере — до отправки на сервер.
// Правила совпадают с серверными (backend/src/lib/schemas.js): сервер всё равно проверяет
// всё ещё раз, а здесь покупатель сразу видит, что исправить, без лишнего запроса.

export type FieldErrors = Record<string, string>;

const HTML_CHARS = /[<>]/;

export function checkName(value: string): string | undefined {
  const name = value.trim();
  if (name.length < 2) return "Введите имя — минимум 2 символа";
  if (name.length > 60) return "Максимум 60 символов";
  if (HTML_CHARS.test(name)) return "Символы < и > не допускаются";
}

export function checkEmail(value: string): string | undefined {
  const email = value.trim();
  if (!email) return "Введите e-mail";
  if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return "Неверный e-mail, например aigerim@mail.kz";
}

/** Телефон Казахстана в любом привычном виде: +7 777…, 8 777…, 777… */
export function normalizePhone(value: string): string | null {
  let phone = value.replace(/[\s()-]/g, "");
  if (phone.startsWith("8") && phone.length === 11) phone = `+7${phone.slice(1)}`;
  if (/^7\d{9}$/.test(phone)) phone = `+7${phone}`;
  if (!/^\+?7\d{10}$/.test(phone)) return null;
  return phone.startsWith("+") ? phone : `+${phone}`;
}

export function checkPhone(value: string, { optional = false } = {}): string | undefined {
  if (optional && !value.trim()) return undefined;
  if (!normalizePhone(value)) return "Номер должен содержать 10 цифр после +7, например +7 777 123 45 67";
}

export function checkPassword(value: string): string | undefined {
  if (value.length < 8) return "Пароль должен быть не короче 8 символов";
  if (!/\p{L}/u.test(value) || !/\d/.test(value)) return "Пароль должен содержать буквы и цифры";
}

export function checkAddress(value: string): string | undefined {
  const address = value.trim();
  if (address.length < 5) return "Укажите адрес: улица, дом, квартира";
  if (address.length > 200) return "Максимум 200 символов";
  if (HTML_CHARS.test(address)) return "Символы < и > не допускаются";
}

/** Оставляет только поля с ошибками */
export function collectErrors(errors: Record<string, string | undefined>): FieldErrors {
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message)) as FieldErrors;
}
