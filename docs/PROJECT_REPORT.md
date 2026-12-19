# Project report — Baklazhan Market

**Course:** final project, full-stack web application · **Group:** IT-2604
**Team:** Ilya Radionov, Kirill Shevtsov, Ruslan Zakirov, Egor Bazhan
**Domain:** E-commerce system
**Repository:** https://github.com/ShevtsovKirill/baklazhan_project

## 1. Problem

Grocery delivery in Almaty is served by large services such as Arbuz.kz, Magnum on Kaspi.kz, Airba Fresh and
the Wolt and Glovo aggregators. They compete on range: thousands of products in one feed, where alcohol and
tobacco are just another category. For a shopper who wants a quick, focused purchase this means a lot of
scrolling, and for responsible selling it means age-restricted goods sit next to everyday food.

## 2. Goal

Build a store where the shopper first chooses **why** they are shopping — Healthy, Treats or 21+ — and then
sees only what fits that choice. 21+ goods live in a separate mode that opens only after an age check the
server verifies.

## 3. Requirements and how they are met

| Requirement | Implementation |
| --- | --- |
| Responsive UI, navigation, client-side validation | Next.js 16 + TypeScript, CSS Modules; layouts from 360 px; mode switch, breadcrumbs, category URLs; checkout, registration, profile and admin forms validated in the browser (`frontend/src/lib/validation.ts`) |
| Server-side logic, routing, error handling | Express 5 with routers per area, services for business logic (prices, delivery, order rules), a single error format, no stack traces in production |
| REST API | 39 endpoints, correct HTTP methods and status codes, JSON only — [API.md](API.md). A second service (FastAPI) serves recommendations |
| Database: 3+ related entities, keys, CRUD, validation | PostgreSQL, 10 tables with primary and foreign keys and CHECK constraints — [DATABASE.md](DATABASE.md); full CRUD for products, orders, feedback and customers; seed with 130 real-looking products |
| Registration, login, logout, two roles | Customers register and sign in at `/account` and manage their orders; administrators sign in at `/admin` and manage products, orders, customers and feedback. Separate sessions and cookies per role |
| Secure password storage | bcrypt (cost 12); lockout after 5 wrong passwords; same answer for unknown login and wrong password |
| Protection against common vulnerabilities | Parameterised SQL, strict zod schemas, React escaping + CSP, HttpOnly + SameSite=Strict cookies, CSRF tokens and Origin check, rate limits, body size limit, helmet headers — [SECURITY_REPORT.md](../security/SECURITY_REPORT.md) |
| Testing | 121 automated tests: 40 API (functional, validation, auth, roles, errors), 30 recommendation, 51 security; usability checklist — [TESTING.md](TESTING.md) |
| Version control and documentation | Feature branches merged into `main` through pull requests; README, API, database, testing and deployment docs |
| Deployment | Docker image and Render Blueprint; CI on GitHub Actions — [DEPLOYMENT.md](DEPLOYMENT.md) |

## 4. Architecture

The browser talks only to the Next.js site. The site forwards `/api/*` to the Express API and `/api/reco/*` to
the recommendation service, so cookies stay first-party and no cross-origin requests are needed. In production
all three run in one container next to a managed PostgreSQL database.

## 5. Key decisions

1. **Mode first.** The mode switch sits in the header; every mode has its own categories, filter and texts.
   Pages are prebuilt (static generation), so the catalog loads fast and category links can be shared.
2. **The server decides what matters.** Prices and totals are computed from the database, not taken from the
   browser. The age check is a signed cookie, so writing “verified” into localStorage does not unlock 21+.
3. **Orders without an account, history with one.** Guests can still order (with a private access token);
   signed-in customers get the order in My orders and can cancel it while it is new.
4. **Explainable recommendations.** 21 readable rules (“bought kefir and milk → offer yogurt”) instead of a
   black box. The block always says why the items were picked and never shows alcohol in Healthy.
5. **Listening to shoppers.** A survey of 12 people found 12 problems; 8 were fixed (cross-mode search,
   free-delivery progress bar, mobile filters, flexible phone input, delivery page, feedback form and more) —
   [feedback-report.md](feedback-report.md).

## 6. Development history

| Branch | Stage |
| --- | --- |
| `Front` | First version of the store and its design |
| `section_renaming` | Friendlier name for the Treats section and one shared brand style |
| `feature/nextjs-migration` → PR #1 | Next.js + TypeScript architecture |
| `feature/recommendations` | “Picked for you” service |
| `security` → PR #2 | Security tests and report |
| `main` | Full application: REST API, database, customer accounts, deployment |

## 7. Results

- Working store with two roles, 130 products, orders, recommendations and an admin panel
- 121 automated tests passing; 0 known vulnerabilities in dependencies (`npm audit`)
- One-click deployment from the repository

## 8. Limitations and next steps

- No online payment yet: payment on delivery (planned after choosing a provider)
- No product photos: tiles with emoji and colour
- Rate limits are stored in memory; a multi-server setup would need Redis
- Free hosting sleeps when idle; production would use a paid plan and a CDN
- Selling alcohol online is regulated in Kazakhstan; the 21+ mode demonstrates the age-check flow and would
  need a licence and legal review before real use
