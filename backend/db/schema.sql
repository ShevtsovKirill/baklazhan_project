-- =====================================================
--  Схема базы данных «Баклажан Маркет» (PostgreSQL 14+)
--  Запуск: npm run db:migrate  (повторный запуск безопасен)
-- =====================================================

-- Режимы магазина: Полезное / Вредное / 21+
CREATE TABLE IF NOT EXISTS modes (
  id          TEXT PRIMARY KEY CHECK (id ~ '^[a-z]+$'),
  label       TEXT NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0
);

-- Категории внутри режима
CREATE TABLE IF NOT EXISTS categories (
  slug              TEXT PRIMARY KEY CHECK (slug ~ '^[a-z0-9-]+$'),
  mode_id           TEXT NOT NULL REFERENCES modes(id) ON DELETE RESTRICT,
  title             TEXT NOT NULL,
  description       TEXT,
  is_accented       BOOLEAN NOT NULL DEFAULT FALSE,
  is_framed         BOOLEAN NOT NULL DEFAULT FALSE,
  is_age_restricted BOOLEAN NOT NULL DEFAULT FALSE,  -- алкоголь и табак
  sort_order        INTEGER NOT NULL DEFAULT 0
);

-- Товары
CREATE TABLE IF NOT EXISTS products (
  id                 SERIAL PRIMARY KEY,
  category_slug      TEXT NOT NULL REFERENCES categories(slug) ON UPDATE CASCADE ON DELETE RESTRICT,
  name               TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  emoji              TEXT NOT NULL DEFAULT '🛒',
  tile_color         TEXT NOT NULL DEFAULT '#f1e8ff' CHECK (tile_color ~ '^#[0-9a-fA-F]{6}$'),
  price              INTEGER NOT NULL CHECK (price > 0),
  old_price          INTEGER CHECK (old_price IS NULL OR old_price > price),
  unit               TEXT NOT NULL,
  rating             NUMERIC(2,1) NOT NULL DEFAULT 0 CHECK (rating BETWEEN 0 AND 5),
  country            TEXT NOT NULL,
  is_from_kazakhstan BOOLEAN NOT NULL DEFAULT FALSE,
  is_special         BOOLEAN NOT NULL DEFAULT FALSE,
  is_active          BOOLEAN NOT NULL DEFAULT TRUE,   -- FALSE = снят с продажи (скрыт из каталога)
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS products_category_idx ON products(category_slug);

-- Заказы. id — случайный UUID, чтобы номера нельзя было перебрать.
-- Посмотреть или отменить заказ может только тот, у кого есть токен доступа
-- (хранится только его SHA-256 хэш).
CREATE TABLE IF NOT EXISTS orders (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  number             SERIAL UNIQUE,                   -- короткий номер для людей: «Заказ №1042»
  access_token_hash  TEXT NOT NULL,
  customer_name      TEXT NOT NULL,
  phone              TEXT NOT NULL,
  address            TEXT NOT NULL,
  comment            TEXT,
  status             TEXT NOT NULL DEFAULT 'new'
                     CHECK (status IN ('new', 'confirmed', 'delivering', 'completed', 'cancelled')),
  subtotal           INTEGER NOT NULL CHECK (subtotal >= 0),
  delivery           INTEGER NOT NULL CHECK (delivery >= 0),
  total              INTEGER NOT NULL CHECK (total >= 0),
  has_age_restricted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Строки заказа. Название и цена копируются на момент покупки:
-- если товар потом подорожает или будет удалён, заказ не изменится.
CREATE TABLE IF NOT EXISTS order_items (
  id            SERIAL PRIMARY KEY,
  order_id      UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id    INTEGER REFERENCES products(id) ON DELETE SET NULL,
  product_name  TEXT NOT NULL,
  price         INTEGER NOT NULL CHECK (price > 0),
  quantity      INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 50)
);
CREATE INDEX IF NOT EXISTS order_items_order_idx ON order_items(order_id);

-- Отзывы покупателей
CREATE TABLE IF NOT EXISTS feedback (
  id          SERIAL PRIMARY KEY,
  name        TEXT,
  email       TEXT,
  rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  message     TEXT NOT NULL CHECK (char_length(message) BETWEEN 3 AND 2000),
  page        TEXT,
  status      TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'read', 'archived')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Администраторы (пароль хранится только как bcrypt-хэш)
CREATE TABLE IF NOT EXISTS admin_users (
  id               SERIAL PRIMARY KEY,
  username         TEXT NOT NULL UNIQUE,
  password_hash    TEXT NOT NULL,
  failed_attempts  INTEGER NOT NULL DEFAULT 0,       -- защита от подбора пароля
  locked_until     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Сессии администраторов. В cookie лежит случайный токен, в базе — только его хэш.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  csrf_token  TEXT NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions(expires_at);

-- Покупатели: вторая роль после администратора. Регистрируются сами,
-- видят и отменяют свои заказы. Пароль хранится только как bcrypt-хэш.
CREATE TABLE IF NOT EXISTS customers (
  id               SERIAL PRIMARY KEY,
  email            TEXT NOT NULL UNIQUE CHECK (email = lower(email) AND char_length(email) <= 120),
  name             TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  phone            TEXT,
  password_hash    TEXT NOT NULL,
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,     -- FALSE = заблокирован администратором
  failed_attempts  INTEGER NOT NULL DEFAULT 0,
  locked_until     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Сессии покупателей (отдельно от сессий администраторов)
CREATE TABLE IF NOT EXISTS customer_sessions (
  token_hash   TEXT PRIMARY KEY,
  customer_id  INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  csrf_token   TEXT NOT NULL,
  expires_at   TIMESTAMPTZ NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_sessions_expires_idx ON customer_sessions(expires_at);

-- Заказ вошедшего покупателя привязан к его аккаунту (гостевой заказ — customer_id IS NULL)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS orders_customer_idx ON orders(customer_id);
