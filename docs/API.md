# REST API

Base URL: `/api` (on the site — Next.js forwards it to the Express server; locally the API also answers
directly on `http://localhost:4000/api`).

All requests and responses are JSON. Every request body is validated by a strict zod schema
(`backend/src/lib/schemas.js`): unknown fields, wrong types and too-long strings are rejected.

## Conventions

| | |
| --- | --- |
| Success | `200 OK`, `201 Created` (with `Location` for orders) |
| Errors | `{ "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [{ "field": "customer.phone", "message": "…" }] } }` |
| Common codes | `400` validation, `401` not signed in, `403` forbidden / CSRF / age, `404` not found, `409` conflict, `413` body too large, `415` not JSON, `422` product unavailable, `423` account locked, `429` rate limit |
| Sessions | `HttpOnly; SameSite=Strict` cookies: `bk_session` (admin), `bk_customer` (customer) |
| CSRF | Changing requests of a signed-in user send the token from login in the `X-CSRF-Token` header |
| Rate limits | 300 req/min per IP; 20 writes/min; 10 failed logins per 15 min |

## Health

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| GET | `/health` | public | Server and database status |

## Catalog (read)

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| GET | `/modes` | public | Modes with their categories |
| GET | `/products` | public | Products. Query: `mode`, `category`, `search`, `maxPrice`, `sort` (`recommended`, `price-asc`, `price-desc`, `rating`). 21+ products only with a valid age cookie |
| GET | `/products/:id` | public | One product, `404` if missing |

## Age check

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/age/verify` | public | `{ day, month, year }` → signed `bk_age` cookie if 21+, else `403 TOO_YOUNG` |
| GET | `/age/status` | public | `{ verified: boolean }` |
| DELETE | `/age` | public | Forget the age check |

## Orders

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/orders` | public | `{ items: [{ productId, quantity }], customer: { name, phone, address }, comment? }`. The server computes prices and delivery. A signed-in customer's order is linked to the account. Returns `{ order, accessToken }` |
| GET | `/orders/:id` | order owner | Header `X-Order-Token` |
| PATCH | `/orders/:id/cancel` | order owner | Header `X-Order-Token`; only status `new` |

## Customer account

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/account/register` | public | `{ name, email, phone?, password }` → `201 { customer, csrfToken }`, signed in. Password: 8+ chars, letters and digits. `409 EMAIL_TAKEN` |
| POST | `/account/login` | public | `{ email, password }` → `{ customer, csrfToken }`. 5 wrong passwords → `423` for 15 min. Blocked → `403 ACCOUNT_DISABLED` |
| GET | `/account/me` | customer | Current customer and CSRF token |
| PATCH | `/account/me` | customer + CSRF | `{ name, phone }` |
| POST | `/account/logout` | customer + CSRF | Deletes the session |
| GET | `/account/orders` | customer | My orders with items, newest first |
| PATCH | `/account/orders/:id/cancel` | customer + CSRF | Cancel my `new` order; another customer's order → `404` |

## Feedback

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/feedback` | public | `{ rating 1–5, message, name?, email?, page? }` |
| GET | `/feedback/stats` | public | Average rating and distribution |

## Administrator

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/auth/login` | public | `{ username, password }` → `{ user, csrfToken }` |
| GET | `/auth/me` | admin | Current admin and CSRF token |
| POST | `/auth/logout` | admin + CSRF | Deletes the session |
| GET | `/admin/stats` | admin | Orders, revenue, products, feedback |
| GET | `/admin/products` | admin | All products, including hidden and 21+ |
| GET | `/admin/products/:id` | admin | One product |
| POST | `/admin/products` | admin + CSRF | Create a product |
| PUT | `/admin/products/:id` | admin + CSRF | Update a product |
| DELETE | `/admin/products/:id` | admin + CSRF | Delete a product |
| GET | `/admin/orders` | admin | Orders, `?status=` filter |
| GET | `/admin/orders/:id` | admin | Order with items |
| PATCH | `/admin/orders/:id` | admin + CSRF | `{ status }` |
| DELETE | `/admin/orders/:id` | admin + CSRF | Delete an order |
| GET | `/admin/customers` | admin | Customers with order count and total |
| PATCH | `/admin/customers/:id` | admin + CSRF | `{ isActive }` — block or unblock; blocking ends all sessions |
| GET | `/admin/feedback` | admin | Feedback list |
| PATCH | `/admin/feedback/:id` | admin + CSRF | `{ status }` |
| DELETE | `/admin/feedback/:id` | admin + CSRF | Delete feedback |

## Recommendation service (`/api/reco`)

FastAPI, interactive docs at `http://localhost:8000/docs` when run locally.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/reco/health` | Products and rules loaded |
| POST | `/reco/orders` | `{ user_id, items: { productId: quantity } }` — add to purchase history |
| GET | `/reco/recommendations` | `?user_id=&mode=&cart=1,2` → `{ title, reason, rule, product_ids }` |

## Example

```http
POST /api/account/register
Content-Type: application/json

{ "name": "Aigerim", "email": "aigerim@example.kz", "password": "Baklazhan2026" }
```

```http
HTTP/1.1 201 Created
Set-Cookie: bk_customer=…; Path=/api; HttpOnly; SameSite=Strict

{ "customer": { "id": 1, "email": "aigerim@example.kz", "name": "Aigerim", "phone": null }, "csrfToken": "…" }
```
