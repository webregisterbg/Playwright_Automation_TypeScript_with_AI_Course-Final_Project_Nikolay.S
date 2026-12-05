# Final project: test automation framework for BookNest

At the end of the course you build a **complete Playwright + TypeScript test setup** for a
real-looking web application: an online bookstore called **BookNest**. The app has a
frontend and a REST API. It runs locally and needs no internet, database or extra packages.

You decide **how** to test it. This document describes **what** the application does and
**which business cases** matter. It does not give step-by-step test scripts. Turning business
cases into good, reliable tests is the job.

> 📏 Grading is described in [GRADING.md](./GRADING.md) (100 points). Read it **before**
> you start. Plain tests that work earn a pass, but the top grades go to a scalable framework.

**See how the app works inside:** open [booknest-flow.html](booknest-flow.html) in a browser (no server
needed). It is an animated walkthrough of three flows: login and session, cart and prices, checkout and
orders. It shows the real code from `app/` and explains the app, not the tests you have to write.

---

## 1. Start the application

From the repository root:

```bash
npm install                 # once, if you have not done it yet
npm run start:final         # BookNest on http://localhost:3003
```

Open <http://localhost:3003> in the browser. Stop the server with `Ctrl+C`.

- A different port: `PORT=4000 npm run start:final`
- Health check: `GET http://localhost:3003/api/health` returns `{ "status": "ok" }`
- **All data lives in memory and is reset every time the server restarts.**
- Your Playwright config should start the app automatically with
  [`webServer`](https://playwright.dev/docs/test-webserver). The command is
  `node app/server.mjs`, run from this folder. See Lectures 5 and 6 for examples.

### Demo accounts

| Role     | Email                    | Password       |
| -------- | ------------------------ | -------------- |
| Admin    | `admin@booknest.test`    | `Admin123!`    |
| Customer | `customer@booknest.test` | `Customer123!` |

You can register as many new customers as you need, through the UI or the API.

---

## 2. What the application has

### Pages

| URL           | Who            | What it does                                                                                    |
| ------------- | -------------- | ----------------------------------------------------------------------------------------------- |
| `/`           | everyone       | Catalog: search by title/author, filter by genre, sort, "Add to cart". Filters are kept in the URL (`/?genre=Fantasy&sort=price-asc`). |
| `/books/:id`  | everyone       | Book details: description, price, stock, choose a quantity, add to cart.                       |
| `/register`   | guests         | Create a customer account.                                                                      |
| `/login`      | guests         | Log in. Supports `?returnTo=/some/page` to go back after login.                                |
| `/cart`       | logged in      | Change quantities, remove books, see subtotal, shipping, total and a free-shipping hint.       |
| `/checkout`   | logged in      | Shipping details, optional promo code, place the order.                                         |
| `/orders`     | logged in      | "My orders" history with status.                                                                 |
| `/orders/:id` | logged in      | Order details and confirmation. A `placed` order can be cancelled.                              |
| `/admin`      | admin          | Add books, change stock, delete books. Customers see "Access denied".                            |

The catalog enables its search, genre and sort controls after loading the genres and restoring
the filters from the URL.

The header on every page shows the cart badge (number of items), the logged-in user's name
and a "Log out" button.

> Guests who open a "logged in" page are redirected to `/login?returnTo=...`.
> The session token is stored in `localStorage`, so Playwright's
> [`storageState`](https://playwright.dev/docs/auth) can save and reuse a login.

### Business rules

| Area         | Rule                                                                                                     |
| ------------ | -------------------------------------------------------------------------------------------------------- |
| Registration | Name has at least 2 characters. Email must be valid. Password has at least 8 characters **and** a number. An email can be registered only once (case-insensitive). |
| Login        | Wrong email or password shows "Invalid email or password". Logging out makes the old token invalid.       |
| Catalog      | 6 genres: Fiction, Fantasy, Science, History, Technology, Kids. Books with stock 0 show "Out of stock" and cannot be added. |
| Cart         | Quantity per book: 1 to 10. You cannot add more than the available stock. Adding the same book again increases its quantity. |
| Pricing      | Shipping is **€4.99**. It is **free** when subtotal minus discount is **€50.00 or more**. An empty cart has no shipping. |
| Promo codes  | `WELCOME10` = 10% off, `BOOKWORM20` = 20% off (case-insensitive). Unknown codes are rejected. The discount is rounded to the cent. |
| Checkout     | Full name, address and city are required. Postcode is exactly 4 digits. An empty cart cannot be ordered. Stock is checked again and reduced on order. The cart is emptied after the order. |
| Orders       | Customers see only their own orders. Another customer's order returns "not found". A `placed` order can be cancelled once, and its books go back into stock. |
| Admin        | Only admins can create, update or delete books. Title, author, genre, price > 0 and stock ≥ 0 are validated. |

### API reference

Send JSON objects as request bodies where required. Malformed JSON or a non-object body
returns `400` on endpoints that read a body. Errors look like `{ "error": "message" }`.
Protected endpoints need the header `Authorization: Bearer <token>`. You get the token from
`POST /api/auth/login`.

| Method   | Endpoint                     | Auth     | Success                    | Typical errors   |
| -------- | ---------------------------- | -------- | -------------------------- | ---------------- |
| `GET`    | `/api/health`                | -        | 200 `{ status }`           |                  |
| `POST`   | `/api/auth/register`         | -        | 201 user (no password)     | 400, 409         |
| `POST`   | `/api/auth/login`            | -        | 200 `{ token, user }`      | 400, 401         |
| `POST`   | `/api/auth/logout`           | user     | 204                        | 401              |
| `GET`    | `/api/auth/me`               | user     | 200 user                   | 401              |
| `GET`    | `/api/genres`                | -        | 200 `string[]`             |                  |
| `GET`    | `/api/books?search=&genre=&sort=` | -   | 200 `Book[]`               | 400 (bad `sort`) |
| `GET`    | `/api/books/:id`             | -        | 200 `Book`                 | 404              |
| `POST`   | `/api/books`                 | admin    | 201 `Book` + `Location`    | 400, 401, 403    |
| `PATCH`  | `/api/books/:id`             | admin    | 200 `Book`                 | 400, 401, 403, 404 |
| `DELETE` | `/api/books/:id`             | admin    | 204                        | 401, 403, 404    |
| `GET`    | `/api/promo/:code`           | -        | 200 `{ code, percent }`    | 404              |
| `GET`    | `/api/cart?promo=`           | user     | 200 `Cart`                 | 400, 401         |
| `POST`   | `/api/cart/items`            | user     | 201 `Cart`                 | 400, 401, 404, 409 (stock) |
| `PATCH`  | `/api/cart/items/:bookId`    | user     | 200 `Cart`                 | 400, 404, 409    |
| `DELETE` | `/api/cart/items/:bookId`    | user     | 200 `Cart`                 | 404              |
| `POST`   | `/api/orders`                | user     | 201 `Order` + `Location`   | 400, 401, 409    |
| `GET`    | `/api/orders`                | user     | 200 `Order[]` (newest first) | 401            |
| `GET`    | `/api/orders/:id`            | user     | 200 `Order`                | 401, 404         |
| `POST`   | `/api/orders/:id/cancel`     | user     | 200 `Order`                | 404, 409         |

`sort` values: `title` (default), `price-asc`, `price-desc`, `rating`.

Registration returns the new user without a `Location` header. There is no `/api/users/:id`
endpoint; log in as the new user and call `/api/auth/me` to fetch that profile.
For orders, `shipping` must be a JSON object containing the address fields.

<details>
<summary>Example bodies</summary>

```jsonc
// POST /api/auth/register
{ "name": "Maria Ivanova", "email": "maria@example.com", "password": "Secret123" }

// POST /api/books  (admin)
{ "title": "My Book", "author": "Me", "genre": "Kids", "price": 9.99, "stock": 5, "description": "optional" }

// POST /api/cart/items
{ "bookId": 4, "quantity": 2 }

// POST /api/orders
{ "promoCode": "WELCOME10", "shipping": { "fullName": "Maria Ivanova", "address": "1 Vitosha Blvd", "city": "Sofia", "postcode": "1000" } }

// Book
{ "id": 4, "title": "Dragons of the North", "author": "K. L. Storm", "genre": "Fantasy",
  "price": 18, "stock": 30, "inStock": true, "rating": 4.8, "description": "..." }

// Cart (Order has the same price fields plus id, status, createdAt, shippingAddress, promoCode)
{ "items": [{ "bookId": 4, "title": "...", "price": 18, "quantity": 2, "lineTotal": 36 }],
  "itemCount": 2, "subtotal": 36, "discountPercent": 0, "discount": 0, "shipping": 4.99, "total": 40.99 }
```

</details>

---

## 3. Your task

Build a test automation project for BookNest that:

1. Has **at least 7 UI tests** and **at least 3 API tests**. Every test passes.
2. Runs the UI tests on **Chrome and Firefox** as separate Playwright projects.
3. Runs **in parallel**. Tests must not depend on each other or on the order they run in.
4. Can be split into **2 shards** (`--shard=1/2` and `--shard=2/2`), and both shards pass.
5. Starts the app by itself through `webServer` (nobody should have to start the server by hand).
6. Has a short **README** for your solution: how to install, how to run (all browsers, one
   browser, shards), the project structure and which business cases you covered.

### Rules

- **Do not change anything in [`app/`](./app/).** It is the system under test.
- Put your work in this folder (`lectures/07-final-project/`), next to `app/`. The
  structure is up to you. Your config must be `lectures/07-final-project/playwright.config.ts`,
  so these commands work from the repository root:

  ```bash
  npm run test:final                                  # everything
  npm run test:final -- --project=<your-chrome-project-name>
  npm run test:final -- --shard=1/2
  npm run test:final -- --shard=2/2
  ```

- Use TypeScript. `npx tsc --noEmit -p .` must pass.
- Generated folders (`test-results/`, `playwright-report/`, `.auth/`) must not be committed.

---

## 4. Business cases to cover

Each test should prove one **business case**: an outcome a real user or the business cares
about. Pick the cases you think give the most value. Cover different areas rather than
seven variations of the same thing. The IDs help you reference them in your README and test
titles. You do not need to cover every case.

### A. Accounts and access
- **A1** A new visitor can create an account and then log in with it.
- **A2** Registration rejects invalid input (name, email, password rules), and the user sees why.
- **A3** An email address that is already registered cannot be used again.
- **A4** Wrong credentials do not log the user in, and the user is told so.
- **A5** After logging out, the user can no longer reach their cart or orders, and the old session token stops working.
- **A6** A guest who tries to open a protected page is asked to log in and afterwards lands on the page they wanted.

### B. Finding books
- **B1** Searching by part of a title or an author shows only matching books.
- **B2** Filtering by genre shows only books of that genre.
- **B3** Sorting by price or rating orders the results correctly.
- **B4** A search with no matches tells the user nothing was found.
- **B5** A link with filters in the URL opens the catalog with those filters applied.
- **B6** An out-of-stock book is clearly marked and cannot be bought.

### C. Cart
- **C1** A customer can add books to the cart, and the cart badge shows the correct number of items.
- **C2** Changing a quantity updates the line total, the subtotal and the total.
- **C3** Removing a book updates the cart, and an empty cart says it is empty.
- **C4** A customer cannot put more copies in the cart than are in stock, or more than the per-book limit.
- **C5** Each customer has their own cart. One customer's actions do not change another customer's cart.

### D. Checkout and pricing
- **D1** A customer can buy books end to end and gets an order confirmation with the right items and total.
- **D2** Shipping is charged below the free-shipping threshold and is free from the threshold upwards. Check both sides of the boundary.
- **D3** A valid promo code reduces the price, and an invalid one is rejected with a message.
- **D4** A promo discount can move an order from free shipping back to paid shipping.
- **D5** Checkout does not accept missing or invalid shipping details.
- **D6** After a successful order the cart is empty and the stock of the bought books goes down.

### E. Orders
- **E1** A placed order appears in "My orders" with its status and total.
- **E2** A customer can cancel a placed order, the status changes, and the books go back into stock.
- **E3** A cancelled order cannot be cancelled again.
- **E4** A customer cannot see another customer's order.

### F. Administration
- **F1** An admin can add a new book, and customers can then find and buy it.
- **F2** Adding a book with invalid data is rejected with clear messages.
- **F3** An admin can set a book's stock to 0, and the catalog then shows it as out of stock.
- **F4** An admin can delete a book, and it disappears from the catalog.
- **F5** Customers and guests cannot manage books, in the UI or through the API.

### G. API contract (good candidates for the API tests)
- **G1** Successful calls return the documented status code and response shape. When a resource has a documented retrieval endpoint (for example, books or orders), it can be fetched after creation.
- **G2** Protected endpoints return 401 without a token and 403 for the wrong role.
- **G3** Invalid input returns 400 with a helpful error message. Conflicts return 409.
- **G4** Unknown resources return 404.
- **G5** Sensitive data, such as passwords, is never returned by the API.

---

## 5. Things you will run into (on purpose)

- **Shared, in-memory data.** All tests talk to one server, and in parallel runs other tests
  change data at the same time. Counting "all books" or buying the last copy of a seeded book
  can make tests flaky. How will you keep each test's data independent?
- **Setting up state through the UI is slow.** Do you need to click through registration
  and login in every test that is not about registration or login?
- **The same steps and selectors appear in many tests.** Where should they live, so that
  one UI change does not mean editing ten tests?
- **Cleanup.** Delete test books, remove leftover cart items on any reused account, and cancel
  placed test orders before deleting their books if stock needs to be restored. There is no
  API to delete accounts or orders. Use a unique customer per test, and leave those records
  to the server reset.
- **Prices are money.** Check them exactly, and know where your expected values come from.
- **Dialogs.** "Cancel order" and "Delete" ask for confirmation with a native `confirm()`.

The lectures already showed tools for each of these problems:
[Lecture 3](../03-pom/) (POM), [Lecture 4](../04-workshop/PATTERNS.md) (patterns),
[Lecture 5](../05-api-testing/README.md) (API clients, fixtures, `storageState`, seeding through the API)
and [Lecture 6](../06-scaling/README.md) (data-driven tests, hooks, projects, parallel and sharding).

---

## 6. Submission

1. Work in your own project.
2. Before you submit, check the self-check list at the end of [GRADING.md](./GRADING.md).
3. Submit the project as an archive (delete `node_modules` before that) or attach a GitHub link. 
