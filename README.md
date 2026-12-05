# BookNest test framework

A Playwright + TypeScript framework for the BookNest online bookstore (`app/`). It covers every business case of the course assignment (A1–G5) with UI tests, API tests or both. It adds edge-case, security and performance tests on top.

The application (`app/`) is copied unchanged from the course final project (`lectures/07-final-project/`); the requirements and grading are documented there. The application code was not modified.

---

## 1. Quick start

Requirements: Node.js 20.11 or newer, and Google Chrome (or install it with Playwright, see below).

```bash
npm ci                                   # install the exact dependency versions
npx playwright install chrome firefox    # browsers (skip what is already installed)
npx tsc --noEmit -p .                    # type check the whole framework
npm run test:final                       # starts BookNest automatically and runs everything
npx playwright show-report               # open the HTML report
```

Playwright starts the app itself (`webServer` in `playwright.config.ts`), waits for `/api/health`, and stops it when the run ends. Every start resets the in-memory data.

## 2. Running tests

| Goal | Command |
|---|---|
| Everything (api + performance + chrome + firefox) | `npm run test:final` |
| UI tests in Google Chrome only | `npm run test:chrome` |
| UI tests in Firefox only | `npm run test:firefox` |
| API tests only (no browser, run once) | `npm run test:api` |
| Performance tests | `npm run test:performance` |
| Security tests (API + UI) | `npm run test:security` |
| Edge-case tests | `npm run test:edge` |
| Smoke subset | `npx playwright test --grep @smoke` |
| CI-style split into 2 shards | `npm run test:shard1` and `npm run test:shard2` |
| One file / one test | `npx playwright test tests/ui/cart.spec.ts` / `npx playwright test -g "C2"` |
| Watch the browser | `npm run test:headed` |
| Step through with the inspector | `npm run test:debug -- tests/ui/checkout.spec.ts` |
| Playwright UI mode | `npm run test:ui-mode` |
| List tests without running them | `npx playwright test --list` |
| Stress the isolation | `npx playwright test --workers=4 --repeat-each=3` |

**Environment variables** (all optional, read only in `config/env.ts`):

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3003` | Port of the local BookNest server |
| `BASE_URL` | `http://localhost:$PORT` | Test an already running server (then Playwright does not start one) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | the demo admin of BookNest | Admin account used by the tests |
| `PERF_API_MEDIAN_MS`, `PERF_API_P95_MS`, `PERF_CONCURRENT_BATCH_MS`, `PERF_PAGE_DCL_MS`, `PERF_CATALOG_READY_MS` | 300 / 1000 / 5000 / 3000 / 5000 | Performance budgets |
| `CI` | unset | Turns on `forbidOnly`, 2 retries, 2 workers and the blob reporter |

PowerShell syntax for variables: `$env:PORT = '4000'; npm run test:final`.

## 3. Project structure

```
config/env.ts            URLs, port, admin account and performance budgets: the ONLY place for them
test-data/               business rules and data-driven tables (with explicit expected values)
  business-rules.ts        shipping fee, free-shipping threshold, promo codes, genres, expectedSummary()
  factories.ts             buildCustomer / buildBook / buildShipping: unique data on every call
  *-cases.ts, shipping-boundaries.ts   registration, quantity, book, checkout and access-control tables
api/                     typed API clients (one method per endpoint, every method returns APIResponse)
  BaseApi.ts               request context + optional Bearer token
  AuthApi, BooksApi, CartApi, OrdersApi, SystemApi, BookNestApi (all clients of one identity)
  models.ts, readJson.ts   response types; typed body reader for setup steps
pages/                   page objects (locators + business actions, no assertions)
  components/Header.ts     shared header: cart badge, greeting, Log out, nav links
  BasePage, CatalogPage, BookDetailsPage, LoginPage, RegisterPage, CartPage,
  CheckoutPage, OrdersPage, OrderDetailsPage, AdminPage
fixtures/                Playwright fixtures (test.extend)
  api.fixture.ts           guestApi, admin, customer, createCustomer, books, shop, testData (cleanup)
  ui.fixture.ts            page objects, signedInCustomer, signedInAdmin, openBrowserAs (second browser)
  support/                 sessions, TestDataRegistry, BookFactory, ShopHelper
helpers/                 money in cents <-> "€x.yy", API assertions, performance statistics, order checks
tests/
  api/                     API tests                      -> project "api" (run once)
  security/*.api.spec.ts   API security tests             -> project "api"
  security/*.ui.spec.ts    browser security tests         -> projects "chrome" and "firefox"
  ui/                      UI tests                       -> projects "chrome" and "firefox"
  performance/             latency, load and page timing  -> project "performance" (run once)
```

Tests import only from `fixtures`: `import { test, expect } from '../../fixtures';`. A test asks for what it needs, for example `async ({ signedInCustomer, books, shop, cartPage }) => ...`.

## 4. How the "Things you will run into" are solved

| Problem | Solution in this framework |
|---|---|
| **One shared in-memory server, parallel workers** (`fullyParallel: true`, two browsers at once) | Every test **owns its data**. The `customer` fixture registers a brand-new customer (unique email) for each test. `books.create()` has the admin create fresh books with a unique title, a known price and a known stock. Tests never change seeded books or the demo customer, so no two tests touch the same record. Catalog tests assert **invariants** ("every card is Fantasy", "prices are sorted", "only my book matches"), never global counts. |
| **Slow setup through the UI** | Only the behaviour under test is clicked. The admin **logs in once per worker** (worker-scoped fixture). Customers log in through the API and the token is **written into the browser's localStorage** exactly where `app.js` keeps it (`signedInCustomer`, `signedInAdmin`, `openBrowserAs`). Carts and orders are prepared with `shop.fillCart()` / `shop.placeOrder()` through the API. The login and register forms are used only by the tests about login and registration. |
| **Repeated steps and selectors** | Page objects hold every locator (labels, roles, `data-testid`s, `aria-label`s from the app) and business actions such as `checkout.placeOrder(shipping)`. Typed clients hold every endpoint. Fixtures hand both to the tests ready to use, so one UI change means editing one page object. |
| **Cleanup** | The `testData` registry remembers every book and order a test created. After the test it **first cancels the test's orders that are still `placed`** (which puts the books back in stock), **then deletes the test's books** (which also removes them from every cart). Expected leftovers (409 already cancelled, 404 already deleted, 401 the customer logged out) are tolerated; anything else fails loudly. Customers and orders cannot be deleted through the API, so they are unique per test and disappear when the server restarts. |
| **Money** | Expected totals are computed in **whole cents**, like the server does (`expectedSummary()` in `test-data/business-rules.ts`, `helpers/money.ts`), or written out explicitly in the data tables (`€54.98`, `€44.99`). Money is asserted exactly; floating point is never compared. |
| **Native `confirm()` dialogs** | Handled on purpose inside the page objects (`orderPage.cancelOrder({ confirm })`, `adminPage.deleteBook(title, { confirm })`). They return the dialog text, so tests check what the user was asked. Separate tests **dismiss** the dialogs and check that nothing changed. |
| **Waiting** | Only web-first assertions and `expect.poll`; no fixed sleeps. Catalog actions wait for their own `/api/books` response, so an old "N books found" text is never mistaken for the new result. |
| **Firefox-only timeouts on Windows (environment, not the app)** | Antivirus web protection, such as Avast Web Shield, can hold some of Firefox's connections to the local server for about 10 seconds. Random Firefox tests then time out (a message never appears, a page never finishes loading) while Chrome passes. The server log showed every request answered in 1-2 ms, and with the shield off the Firefox tests passed 580/580 with no stalls. Fix: exclude `localhost` from the web protection (or turn it off while testing). Retries would only hide it. |
## 5. Business-case coverage

UI tests run in **chrome** and **firefox**; API tests run once. The test titles start with the case ID, so `npx playwright test -g "D4"` runs everything for one case.

| ID | Covered by |
|---|---|
| A1 | `ui/accounts`: register in the UI, log in in the UI, header greets by name |
| A2 | `ui/accounts` (data-driven, 3 cases) · `api/auth` (7 cases, all errors at once, smallest valid values, trimming) |
| A3 | `ui/accounts` (other letter case) · `api/auth` (same and other letter case, 409) |
| A4 | `ui/accounts` (message, still logged out, no token stored) · `api/auth` (401, unknown email, missing fields, case-insensitive email, case-sensitive password) |
| A5 | `ui/accounts` (log out, `/cart` `/orders` `/checkout` go to login, old token rejected) · `api/auth` (204, token dead everywhere, second logout, other sessions survive) |
| A6 | `ui/accounts` (guest at `/checkout` comes back after login; guest "Add to cart" goes to login) |
| B1 | `ui/catalog` (part of title, part of author) · `api/books` (case-insensitive, spaces trimmed) |
| B2 | `ui/catalog` · `api/books` (only that genre, combined with search, unknown genre) |
| B3 | `ui/catalog` (price both directions) · `api/books` (price-asc, price-desc, rating, default title, invalid sort 400) |
| B4 | `ui/catalog` ("No books match your search.", "0 books found") |
| B5 | `ui/catalog` (search + genre + sort restored from the URL, results in the right order) |
| B6 | `ui/catalog` (badge and disabled buttons on catalog and details page) · `api/books`, `api/cart` (409) |
| C1 | `ui/cart` (badge counts items; same book again raises the quantity; details page with quantity) · `api/cart` |
| C2 | `ui/cart` (line total, subtotal, shipping, total exact) · `api/cart` (also: the cart uses the current price) |
| C3 | `ui/cart` (remove one, remove last -> empty cart, badge 0) · `api/cart` (404 on second remove) |
| C4 | `ui/cart` ("Only 3 left…", more than 10) · `api/cart` (0, 11, 1.5, "2", -1, 1 and 10 accepted, 6+5, exactly the stock, two steps over stock) |
| C5 | `ui/cart` (two customers in two browsers) · `api/cart` (A cannot change or remove B's lines) |
| D1 | `ui/checkout` (end to end, confirmation with items, totals and address) · `api/orders` (201, Location, full body, price frozen, trimming) |
| D2 | `ui/cart` and `api/cart` (data-driven €49.99 / €50.00 / €50.01: shipping, total and hint) |
| D3 | `ui/checkout` (lower-case code applied, unknown code rejected) · `api/cart`, `api/orders` (spaces, empty code, rounding of €10.05) |
| D4 | `ui/checkout` (FREE -> €4.99, total €44.99, order charged the same) · `api/cart` (also: exactly €50.00 after the discount stays free) |
| D5 | `ui/checkout` (missing name, `12a4`, `12345`; cart kept) · `api/orders` (blank address, missing city, `123`, all at once, not an object, postcode as a number) |
| D6 | `ui/checkout` (empty cart, stock down, empty-cart checkout) · `api/orders` (stock down, last copy, stock re-checked at checkout -> 409) |
| E1 | `ui/orders` (newest first with status and total; empty history) · `api/orders` (only my orders) |
| E2 | `ui/orders` (confirm -> cancelled, stock back; **dismiss** -> still placed) · `api/orders` (also after the book was deleted) |
| E3 | `ui/orders` (no Cancel button) · `api/orders` (409, stock not restored twice) |
| E4 | `ui/orders` ("Order not found" in a second browser) · `api/orders`, `security/access-control` (404 on read and cancel, neighbouring ids, admin can read) |
| F1 | `ui/admin` (admin adds in the UI, a customer in a second browser finds and buys it) · `api/books` |
| F2 | `ui/admin` (empty title, price 0, stock -1, no genre) · `api/books` (unknown genre, price as text, fractional stock, blank author, empty body, PATCH) |
| F3 | `ui/admin` (stock 0 in the admin table -> "Out of stock" for the customer) · `api/books` |
| F4 | `ui/admin` (confirm -> gone from admin, catalog and API; **dismiss** -> kept) · `api/books` (twice, removed from every cart) |
| F5 | `ui/admin` (customer: Access denied; guest: login; admin: link visible) · `security/access-control` (401 / 403 on create, update, delete) |
| G1 | `api/*` (status codes, exact response shapes, `Location` headers followed) |
| G2 | `security/access-control` (no token, forged token, wrong scheme, logged-out token, customer role) · `api/cart`, `api/orders` |
| G3 | `api/*`, `security/input-handling` (validation messages, malformed JSON, arrays, 409 conflicts) |
| G4 | `api/books`, `api/cart`, `api/orders`, `security/input-handling` (book, order, cart line, promo, route); `ui/catalog` ("Book not found") |
| G5 | `security/access-control` (no password in register, login, me, cart or orders) |

## 6. Security tests (`@security`)

* **Authentication and authorization:** guests get 401 and customers get 403 on every admin endpoint, and the book stays unchanged. Forged, empty, injected, wrong-scheme and logged-out tokens are rejected. Every login gets a new token.
* **IDOR:** another customer's order, and the order ids next to mine, return 404 on read and on cancel, with no data in the answer.
* **Mass assignment:** registering with `role: "admin"` or an `id` still creates a normal customer without admin rights. A book's `id`, `rating` and `inStock` cannot be set by the client.
* **Data exposure (G5):** no password in any response.
* **Hostile input:** malformed JSON and non-object bodies get a clean 400 without a stack trace. SQL-like and script-like search values are treated as text. Path traversal (`/..%2Fserver.mjs` and others) never returns server files.
* **Stored XSS:** script payloads in a book title (catalog, details page, cart, admin) and in a registration name (header) are shown as text and never run.
* **Open redirect:** an absolute `returnTo` after login is ignored.

## 7. Performance tests (`@performance`)

* Median and p95 latency of `/api/health`, `/api/books` (with and without filters) and `/api/cart`, from 20 measured calls each.
* 50 parallel catalog requests: all 200, within the time budget.
* **No lost updates:** 5 parallel "add 2 copies" requests of one customer give exactly 10.
* **No overselling:** 5 customers order the last copy at the same moment. Exactly one order succeeds, four get 409, and the stock ends at 0.
* 10 parallel carts do not reserve stock or affect each other.
* Catalog page load measured with the browser's Navigation Timing API, and the time a search takes.

The measurements are attached to each test in the HTML report as JSON. The budgets are deliberately generous because the suite runs fully parallel. Tighten them with the `PERF_*` variables for a dedicated performance run.

## 8. Defects and findings

Known defects are written as tests marked `test.fail()`. They show as passed while the defect exists. When the defect is fixed, Playwright reports them as failed, as a reminder to remove the mark.

| ID | Severity | Finding | Test |
|---|---|---|---|
| **SEC-1** | High | **Open redirect after login.** `login.html` follows any `returnTo` that starts with `/`, so `/login?returnTo=//evil.example/x` sends the user to another site after a real login (a phishing aid). Fix: reject values starting with `//` or `/\`, or resolve with `new URL(returnTo, location.origin)` and require the same origin. | `security/xss-and-redirects.ui.spec.ts` |
| **BUG-1** | Medium | **A price below one cent is accepted and stored as €0.00.** `validateBook` checks `price > 0`, then `Math.round(price * 100)` stores `0.004` as 0 cents, so the book is free. Fix: validate the rounded cent value (`Math.round(price * 100) >= 1`) and allow at most 2 decimals. | `security/input-handling.api.spec.ts` |

Other findings, reported without a test because they are design decisions of the training app:

* No security headers (Content-Security-Policy, X-Content-Type-Options, X-Frame-Options).
* No rate limiting or lockout on `POST /api/auth/login`.
* The session token is kept in `localStorage` and never expires; any XSS could read it.
* `POST /api/auth/register` answers 409 for a known email, so it reveals which emails have accounts (login does not).
* The `Authorization` header is accepted without the `Bearer` prefix (a bare token works).

## 9. Design decisions

* **API tests run once, UI tests in two browsers.** Projects are routed by folder and file name (`testMatch` in `playwright.config.ts`). An HTTP request does not depend on the browser, so running API tests twice would only cost time.
* **Fixtures over hooks.** Everything a test needs (identities, data, page objects, cleanup) is a fixture, created only when the test asks for it and always torn down, even when the test fails.
* **Assertions live in tests.** Page objects and API clients never assert. `readJson()` throws a descriptive error for failed preconditions, and `helpers/api-assertions.ts` holds reusable test assertions (`expectApiError` checks the status *and* the exact error body).
* **Data-driven tables with explicit expected values** (`test-data/*-cases.ts`), so one table drives the UI and the API tests of the same rule.
* **Debugging artefacts on failure only:** trace, video and screenshot are kept for failed tests. CI runs write blob reports that `npx playwright merge-reports` combines.
