import { z } from "zod";
import { config } from "../config.js";

// Схемы проверки входящих данных (zod).
// Принцип «белого списка»: принимаем только ожидаемые поля нужного типа и длины.

const { shop } = config;

/** Обычный текст без HTML-разметки и управляющих символов */
const plainText = (min, max) =>
  z
    .string()
    .trim()
    .min(min, `Минимум ${min} символа`)
    .max(max, `Максимум ${max} символов`)
    .refine((value) => !/[<>]/.test(value), "Символы < и > не допускаются")
    .refine((value) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value), "Недопустимые символы");

/**
 * Телефон Казахстана → +77771234567. Принимаются +7 777…, 8 777… и просто 777 123 45 67
 * (Lab 7, P4: участники вводили номер без +7 и не понимали ошибку).
 */
const kzPhone = z
  .string()
  .max(30)
  .transform((value) => value.replace(/[\s()-]/g, ""))
  .transform((value) => (value.startsWith("8") && value.length === 11 ? `+7${value.slice(1)}` : value))
  .transform((value) => (/^7\d{9}$/.test(value) ? `+7${value}` : value))
  .refine((value) => /^\+?7\d{10}$/.test(value), "Номер должен содержать 10 цифр после +7, например +7 777 123 45 67")
  .transform((value) => (value.startsWith("+") ? value : `+${value}`));

export const idParam = z.object({ id: z.coerce.number().int().positive() }).strict();
export const uuidParam = z.object({ id: z.uuid("Неверный номер заказа") }).strict();

// ---------- каталог ----------
export const productQuery = z
  .object({
    mode: z.enum(["healthy", "junk", "adult"]).optional(),
    category: z.string().regex(/^[a-z0-9-]{1,40}$/).optional(),
    search: z.string().trim().max(60).optional(),
    maxPrice: z.coerce.number().int().positive().max(10_000_000).optional(),
    sort: z.enum(["recommended", "price-asc", "price-desc", "rating"]).default("recommended"),
  })
  .strict();

// ---------- возраст ----------
export const birthDate = z
  .object({
    day: z.number().int().min(1).max(31),
    month: z.number().int().min(1).max(12),
    year: z.number().int().min(1900).max(new Date().getFullYear()),
  })
  .strict();

// ---------- заказы ----------
export const orderCreate = z
  .object({
    items: z
      .array(
        z
          .object({
            productId: z.number().int().positive(),
            quantity: z.number().int().min(1).max(shop.maxQuantityPerItem),
          })
          .strict(),
      )
      .min(1, "Корзина пуста")
      .max(shop.maxItemsPerOrder)
      .refine((items) => new Set(items.map((i) => i.productId)).size === items.length, "Товары повторяются"),
    customer: z
      .object({
        name: plainText(2, 60),
        phone: kzPhone,
        address: plainText(5, 200),
      })
      .strict(),
    comment: plainText(0, 500).optional(),
  })
  .strict();

export const orderStatus = z
  .object({ status: z.enum(["new", "confirmed", "delivering", "completed", "cancelled"]) })
  .strict();

// ---------- отзывы ----------
export const feedbackCreate = z
  .object({
    name: plainText(0, 60).optional(),
    email: z.union([z.literal(""), z.email("Неверный e-mail").max(120)]).optional(),
    rating: z.number().int().min(1).max(5),
    message: z.string().trim().min(3, "Напишите хотя бы пару слов").max(2000),
    page: z.string().max(200).regex(/^\/[\w\-/]*$/).optional(),
  })
  .strict();

export const feedbackStatus = z.object({ status: z.enum(["new", "read", "archived"]) }).strict();

// ---------- авторизация ----------
export const login = z
  .object({
    username: z.string().trim().min(1).max(50),
    password: z.string().min(1).max(200),
  })
  .strict();

// ---------- аккаунт покупателя ----------
const email = z.string().trim().toLowerCase().max(120).pipe(z.email("Неверный e-mail"));

/** Пароль: от 8 символов, хотя бы одна буква и одна цифра */
const newPassword = z
  .string()
  .min(8, "Пароль должен быть не короче 8 символов")
  .max(200)
  .refine((value) => /\p{L}/u.test(value) && /\d/.test(value), "Пароль должен содержать буквы и цифры");

export const customerRegister = z
  .object({
    name: plainText(2, 60),
    email,
    phone: kzPhone.optional(),
    password: newPassword,
  })
  .strict();

export const customerLogin = z
  .object({
    email: z.string().trim().toLowerCase().min(1).max(120),
    password: z.string().min(1).max(200),
  })
  .strict();

export const customerProfile = z
  .object({
    name: plainText(2, 60),
    phone: z.union([z.literal(""), kzPhone]).optional(),
  })
  .strict();

export const customerStatus = z.object({ isActive: z.boolean() }).strict();

// ---------- товары (админка) ----------
export const productInput = z
  .object({
    categorySlug: z.string().regex(/^[a-z0-9-]{1,40}$/),
    name: plainText(2, 120),
    emoji: z.string().trim().min(1).max(8).default("🛒"),
    tileColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#f1e8ff"),
    price: z.number().int().positive().max(10_000_000),
    oldPrice: z.number().int().positive().max(10_000_000).nullable().default(null),
    unit: plainText(1, 40),
    rating: z.number().min(0).max(5).default(0),
    country: plainText(2, 60),
    isFromKazakhstan: z.boolean().default(false),
    isSpecial: z.boolean().default(false),
    isActive: z.boolean().default(true),
  })
  .strict()
  .refine((p) => p.oldPrice === null || p.oldPrice > p.price, {
    message: "Старая цена должна быть больше новой",
    path: ["oldPrice"],
  });
