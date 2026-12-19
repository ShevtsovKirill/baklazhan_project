# Testing

121 automated tests in three suites, plus lint and type checks for the frontend and a manual usability checklist.

| Suite | Folder | Tests | Runs in CI |
| --- | --- | --- | --- |
| REST API functional tests | `backend/tests` | 40 | yes |
| Recommendation rules and API | `recommendations/test_recommendations.py` | 30 | yes |
| Security tests | `security/tests` | 51 | no (needs a running app) |
| Frontend lint, type check and build | `frontend` | — | yes |

## REST API (`cd backend && npm test`)

Run against a real PostgreSQL test database (`baklazhan_test`), recreated before each file.

| Area | What is checked |
| --- | --- |
| Functional | Catalog filters and sorting, order totals computed by the server, free delivery from 8,000 ₸, order lookup and cancellation, feedback stats |
| CRUD | Products: create → read → update → delete; orders: list, status, delete; feedback: list, status, delete; customers: list, block |
| Input validation | Empty cart, bad phone, unknown product, old price lower than price, short password, password without digits, bad e-mail, HTML in names, extra fields such as `role` |
| Authentication | Admin and customer login, logout, wrong password and unknown e-mail give the same answer, lockout after 5 failures, HttpOnly and SameSite cookies |
| Authorization | Admin routes need an admin session; a customer can't open the admin panel; a customer can't cancel someone else's order; CSRF token required for changes; blocked customer is signed out |
| Error handling | Unknown route → 404 in one format; broken JSON → 400 without stack traces; 409 for a taken e-mail; 409 for cancelling a confirmed order |

Last run: **40 passed, 0 failed**.

## Recommendations (`pytest recommendations -q`)

Rule matching, picking the strongest rule, staying inside the current mode, never offering already bought items,
fallback to bestsellers, and the FastAPI endpoints. Last run: **30 passed**.

## Security (`cd security && npm test`)

Start the app first (API on :4000, site on :3000), then run the suite. It refuses to target anything but localhost.
SQL injection 8, XSS 5, CSRF 7, access control 17, headers and leaks 5, DoS and rate limits 7, brute force 2.
Last run against this version: **51 passed, 0 failed**. Full report: [security/SECURITY_REPORT.md](../security/SECURITY_REPORT.md).

## Usability checklist (manual)

Go through it before the demo in Chrome on a desktop and on a phone-sized screen (390 px).

| # | Scenario | Expected |
| --- | --- | --- |
| 1 | Switch between Healthy, Treats and 21+ | Categories, search hint and filters change; 21+ asks for the date of birth |
| 2 | Enter an under-21 date of birth | Access denied with a clear message |
| 3 | Add products, open the cart | Totals and “add X ₸ for free delivery” update instantly |
| 4 | Submit checkout with empty fields | Errors under each field before anything is sent |
| 5 | Enter the phone as 8 777 123 45 67 | Accepted and stored as +77771234567 |
| 6 | Register with a short password | Error under the password field |
| 7 | Register, place an order, open My orders | The order is listed with items and total; it can be cancelled while new |
| 8 | Sign in as admin, open Customers, block the customer | The customer is signed out and can't sign in again |
| 9 | Open the site on a phone | Header in two rows, filters behind a button, cards in two columns |
| 10 | Open a wrong address | 404 page in the store's style with a link home |

The customer survey with 12 participants and the fixes made after it are in [feedback-report.md](feedback-report.md).
