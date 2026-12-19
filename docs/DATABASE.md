# Database

PostgreSQL 14+. The schema is in [`backend/db/schema.sql`](../backend/db/schema.sql); `npm run db:migrate`
creates it (safe to run again), `npm run db:seed` loads the catalog, the administrator and the demo customer.

## ER diagram

```mermaid
erDiagram
  modes ||--o{ categories : contains
  categories ||--o{ products : contains
  orders ||--|{ order_items : "has lines"
  products |o--o{ order_items : "bought as"
  customers |o--o{ orders : places
  customers ||--o{ customer_sessions : "signed in with"
  admin_users ||--o{ sessions : "signed in with"

  modes { text id PK  text label  int sort_order }
  categories { text slug PK  text mode_id FK  text title  bool is_age_restricted }
  products { serial id PK  text category_slug FK  text name  int price  int old_price  text country  bool is_active }
  orders { uuid id PK  serial number  int customer_id FK  text status  int subtotal  int delivery  int total  text access_token_hash }
  order_items { serial id PK  uuid order_id FK  int product_id FK  text product_name  int price  int quantity }
  customers { serial id PK  text email UK  text name  text phone  text password_hash  bool is_active }
  customer_sessions { text token_hash PK  int customer_id FK  text csrf_token  timestamptz expires_at }
  admin_users { serial id PK  text username UK  text password_hash  int failed_attempts }
  sessions { text token_hash PK  int user_id FK  text csrf_token  timestamptz expires_at }
  feedback { serial id PK  int rating  text message  text status }
```

## Tables

| Table | Purpose | Keys and relationships |
| --- | --- | --- |
| `modes` | Healthy, Treats, 21+ | PK `id` |
| `categories` | 22 categories inside modes | PK `slug`, FK `mode_id → modes` (RESTRICT) |
| `products` | 130 products | PK `id`, FK `category_slug → categories` (RESTRICT, UPDATE CASCADE) |
| `orders` | Orders | PK `id` (random UUID), unique `number`, FK `customer_id → customers` (SET NULL; NULL for a guest order) |
| `order_items` | Order lines; name and price copied at purchase time | PK `id`, FK `order_id → orders` (CASCADE), FK `product_id → products` (SET NULL) |
| `customers` | Registered shoppers (role `customer`) | PK `id`, unique `email` |
| `customer_sessions` | Customer sessions | PK `token_hash`, FK `customer_id → customers` (CASCADE) |
| `admin_users` | Administrators (role `admin`) | PK `id`, unique `username` |
| `sessions` | Admin sessions | PK `token_hash`, FK `user_id → admin_users` (CASCADE) |
| `feedback` | Customer feedback | PK `id` |

Relationships: one-to-many everywhere — a mode has many categories, a category many products, an order many
lines, a customer many orders and sessions. Products and orders are many-to-many through `order_items`.

## Validation in the database

The database is the last line of defence after the zod schemas:

- `products.price > 0`, `old_price > price`, `rating BETWEEN 0 AND 5`, `tile_color ~ '^#[0-9a-fA-F]{6}$'`
- `order_items.quantity BETWEEN 1 AND 50`, `orders.status IN ('new', 'confirmed', 'delivering', 'completed', 'cancelled')`
- `customers.email = lower(email)`, `char_length(name) BETWEEN 2 AND 60`
- `feedback.rating BETWEEN 1 AND 5`, message 3–2000 characters
- Slugs and mode ids match `^[a-z0-9-]+$`

## Security choices

- Passwords: bcrypt hashes only (cost 12)
- Session tokens and order access tokens: only SHA-256 hashes are stored
- Order ids are random UUIDs, so order numbers can't be enumerated
- The app connects as the `baklazhan` user, not as `postgres`
- All queries are parameterised (`$1, $2…`)

## CRUD map

| Entity | Create | Read | Update | Delete |
| --- | --- | --- | --- | --- |
| Product | admin | everyone | admin | admin |
| Order | everyone | owner, admin | owner (cancel), admin (status) | admin |
| Customer | registration | self, admin | self (profile), admin (block) | — (blocked instead) |
| Feedback | everyone | admin | admin (status) | admin |
