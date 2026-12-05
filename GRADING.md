# Final project: success criteria and grading (100 points)

Every point
below can be verified by running a command or by reading the code.

**The idea:** a set of *plain* tests that work and cover the requirements earns a pass
(about **55-60 points**). The remaining points are for building a **scalable framework**: the
kind of code a team could keep extending for years.

| Category                                | Points  |
| --------------------------------------- | ------- |
| A. Test coverage and test quality       | 30      |
| B. Execution setup (browsers, parallel, shards) | 20 |
| C. Framework design (scalability)       | 35      |
| D. Code quality and documentation       | 15      |
| **Total**                               | **100** |

**100 is the maximum.** There are no bonus points. Extras such as a CI workflow (for example
GitHub Actions running the 2 shards in a matrix and merging the reports) are welcome and get
feedback, but they add no points and cannot raise a score above 100.

---

## 0. Entry requirements (checked first)

The project is graded only if **all** of these are true. If one fails, the project is returned
for a fix. If it is not fixed, the maximum is **40 points**, graded on the code only.

- [ ] `npm run test:final` runs from the repository root without starting anything by hand, and all tests pass.
- [ ] There are at least **7 UI tests** and at least **3 API tests**. A "test" is one `test(...)` case. Data-driven cases count separately, but at most 3 cases from one data set count toward the minimum.
- [ ] Nothing in `app/` was changed.

---

## A. Test coverage and test quality (30 points)

| #  | Criterion | Points | Full points when... |
| -- | --------- | ------ | -------------------- |
| A1 | UI tests prove business cases | 10 | ≥ 7 UI tests, each proving a business case from the README (section 4) with a clear outcome check. Partial: 1 point per valid UI test, up to 7. |
| A2 | API tests | 8 | ≥ 3 API tests that check the **status code and the response body**. At least one positive test and at least one negative test (401/403/400/404/409). Partial: 2 points per valid API test, up to 6. |
| A3 | Breadth | 6 | Tests cover at least **5 of the 7 areas** (A-G). 4 areas = 4 points, 3 areas = 2 points, fewer = 0. |
| A4 | Assertion quality | 6 | Web-first assertions (`await expect(locator).toHaveText(...)`, `toBeVisible`, `toHaveURL`...). Tests check the **result** (totals, statuses, messages, data), not only that a page opened. Money is checked exactly. Test titles describe the business case. |

## B. Execution setup (20 points)

| #  | Criterion | Points | Full points when... |
| -- | --------- | ------ | -------------------- |
| B1 | Playwright config | 6 | Own `playwright.config.ts` with `baseURL`, `webServer` (health URL, `reuseExistingServer`), an HTML reporter, `trace`/`screenshot` on failure, and `retries` and `forbidOnly` only on CI. |
| B2 | Chrome + Firefox | 5 | UI tests run in a Chrome project **and** a Firefox project, and both pass. API tests run **once**, in their own project, not again for every browser (2 of the 5 points). |
| B3 | Parallel and independent | 5 | `fullyParallel: true`. The suite passes with `--workers=4` and with `--repeat-each=3`. No test depends on another test's data or order. |
| B4 | Sharding | 4 | `--shard=1/2` and `--shard=2/2` both pass, and together they run every test. Commands or npm scripts for the shards are documented. |

## C. Framework design: scalability (35 points)

This is where plain tests and a framework differ. Ask yourself: *"If the login page changes,
or we add 100 more tests, how many files do I have to touch?"*

| #  | Criterion | Points | Full points when... |
| -- | --------- | ------ | -------------------- |
| C1 | Page Object Model | 8 | Pages (or page components such as the header) are classes with locators and business-level actions (`addToCart(title)`, `placeOrder(address)`). Tests contain **no raw selectors**. Page objects contain **no assertions about business results**; the tests own those. |
| C2 | API client layer | 6 | API calls go through typed clients or services (`AuthApi`, `BooksApi`, `CartApi`...) with typed request and response models. API tests and UI tests (for setup) both use them. No copy-pasted `request.post('/api/...')` across tests. |
| C3 | Custom fixtures | 7 | `test.extend` provides ready objects (page objects, API clients, a logged-in customer, an admin, a fresh book...). Fixtures clean up shared state using the available APIs and isolate records they cannot delete (see [Cleanup](./README.md#5-things-you-will-run-into-on-purpose)). Tests read like business stories. |
| C4 | Test data management | 6 | Unique data per test (factories or builders with `randomUUID()`, not shared hardcoded values). At least **one data-driven test** (an array or JSON of cases, e.g. registration validation or shipping boundaries). Tests do not rely on seeded data that other tests can change (stock, counts). |
| C5 | Fast, reliable setup | 5 | State that is not under test is prepared **through the API**, not by clicking (e.g. seed the cart through the API, then test checkout in the UI). Login is reused through `storageState` and a setup project, or through an API-login fixture. |
| C6 | Configuration and environment | 3 | No hardcoded URLs, ports or credentials in tests. `BASE_URL` (or similar) can point the suite at another server. Constants and test users live in one place. |

## D. Code quality and documentation (15 points)

| #  | Criterion | Points | Full points when... |
| -- | --------- | ------ | -------------------- |
| D1 | Locators | 4 | Stable locators `IDs`, `getByLabel`, `getByText`, `getByTestId`. No very long CSS chains, no `nth()` without a reason. |
| D2 | No flakiness patterns | 3 | No `waitForTimeout`, no `test.only` and no unexplained `test.skip` left in the code. Dialogs are handled on purpose. |
| D3 | TypeScript and structure | 4 | `npx tsc --noEmit -p .` passes, there is no `any` without a reason, names are clear and consistent, and the folders are logical (`pages/`, `api/`, `fixtures/`, `test-data/`, `tests/ui`, `tests/api`, or similar). |
| D4 | Solution README | 4 | Explains install and run (all, one browser, shards, headed or debug), the folder structure, the design decisions, and lists the covered business cases by ID. |

---

## Deductions

| Problem | Deduction |
| ------- | --------- |
| A test fails or is flaky in the teacher's run (each test, max -10) | -2 |
| Generated files committed (`test-results/`, `playwright-report/`, `.auth/`, `node_modules/`) | -2 |
| Real-looking secrets or personal data in the repository | -3 |
| Tests that pass without checking anything meaningful (no or trivial `expect`) | the test does not count for A1 or A2 |

---

## How the teacher verifies it

From the repository root, with no server running:

```bash
npm ci
npx tsc --noEmit -p .
npm run test:final                                   # entry requirement + A
npm run test:final -- --list                         # count UI / API tests per project
npm run test:final -- --project=<chrome-project>     # B2
npm run test:final -- --project=<firefox-project>    # B2
npm run test:final -- --workers=4 --repeat-each=3    # B3: independence and stability
npm run test:final -- --shard=1/2                    # B4
npm run test:final -- --shard=2/2                    # B4
grep -rnE "waitForTimeout|test\.only|xpath=|//\w+\[" lectures/07-final-project --include=*.ts   # D1, D2
git diff --stat main -- lectures/07-final-project/app # must be empty
```

Then the teacher reads the code for categories C and D.

---

## What the grade usually looks like

| Points   | Typical project |
| -------- | --------------- |
| 90-100   | A real framework: POM + API clients + fixtures with cleanup, API-based setup, data-driven tests, Chrome/Firefox/API projects, stable in parallel and in shards, clean README. |
| 75-89    | Good structure (POM and some fixtures or API helpers) but with gaps: some duplicated setup, UI login in many tests, little cleanup, or a missing data-driven test. |
| 60-74    | Working tests with some reuse (e.g. page objects only). Config, browsers and shards are mostly done. |
| 45-59    | **Plain tests**: all inside spec files with raw selectors and copy-pasted steps, but they meet the minimum and pass on both browsers and in shards. |
| < 45     | The minimum requirements are not met, or the suite is unstable. |

---

## Self-check before you submit

- [ ] `npm run test:final` passes from a clean start (no server already running).
- [ ] I have ≥ 7 UI tests and ≥ 3 API tests, and each checks a real business outcome.
- [ ] UI tests run on Chrome **and** Firefox. API tests run once.
- [ ] `--workers=4 --repeat-each=3` passes, so my tests do not depend on each other.
- [ ] `--shard=1/2` and `--shard=2/2` both pass.
- [ ] Tests isolate their data and clean up shared state where the API allows it. I do not rely on counts or stock of seeded books.
- [ ] My tests contain no raw selectors. They use page objects and fixtures.
- [ ] API calls go through typed API clients.
- [ ] At least one data-driven test.
- [ ] No `waitForTimeout`, no `test.only`, no hardcoded URLs or ports in tests.
- [ ] `npx tsc --noEmit -p .` passes.
- [ ] My README explains how to run everything and lists the business cases I covered.
- [ ] I did not change anything in `app/`.
