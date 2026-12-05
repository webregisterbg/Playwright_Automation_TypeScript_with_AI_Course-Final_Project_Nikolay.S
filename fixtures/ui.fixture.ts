// UI fixtures on top of the API fixtures: page objects and logged-in browsers.
// A UI test can mix both layers: prepare state through the API, act and check in the browser.
import type { BrowserContext, Page } from '@playwright/test';
import { env } from '../config/env';
import { AdminPage } from '../pages/AdminPage';
import { BookDetailsPage } from '../pages/BookDetailsPage';
import { CartPage } from '../pages/CartPage';
import { CatalogPage } from '../pages/CatalogPage';
import { CheckoutPage } from '../pages/CheckoutPage';
import { LoginPage } from '../pages/LoginPage';
import { OrderDetailsPage } from '../pages/OrderDetailsPage';
import { OrdersPage } from '../pages/OrdersPage';
import { RegisterPage } from '../pages/RegisterPage';
import { test as apiTest } from './api.fixture';
import { injectSession, type Session } from './support/sessions';

/** All page objects for one browser page. */
export class BookNestPages {
	readonly catalog: CatalogPage;
	readonly book: BookDetailsPage;
	readonly login: LoginPage;
	readonly register: RegisterPage;
	readonly cart: CartPage;
	readonly checkout: CheckoutPage;
	readonly orders: OrdersPage;
	readonly order: OrderDetailsPage;
	readonly admin: AdminPage;

	constructor(readonly page: Page) {
		this.catalog = new CatalogPage(page);
		this.book = new BookDetailsPage(page);
		this.login = new LoginPage(page);
		this.register = new RegisterPage(page);
		this.cart = new CartPage(page);
		this.checkout = new CheckoutPage(page);
		this.orders = new OrdersPage(page);
		this.order = new OrderDetailsPage(page);
		this.admin = new AdminPage(page);
	}
}

export interface UiFixtures {
	catalogPage: CatalogPage;
	bookPage: BookDetailsPage;
	loginPage: LoginPage;
	registerPage: RegisterPage;
	cartPage: CartPage;
	checkoutPage: CheckoutPage;
	ordersPage: OrdersPage;
	orderPage: OrderDetailsPage;
	adminPage: AdminPage;
	/** The `customer` fixture, already logged in in this test's browser page. */
	signedInCustomer: Session;
	/** The admin, already logged in in this test's browser page. */
	signedInAdmin: Session;
	/** Opens a SECOND browser (own context, own localStorage) logged in as `session`. */
	openBrowserAs: (session: Session) => Promise<BookNestPages>;
}

export const test = apiTest.extend<UiFixtures>({
	catalogPage: async ({ page }, use) => use(new CatalogPage(page)),
	bookPage: async ({ page }, use) => use(new BookDetailsPage(page)),
	loginPage: async ({ page }, use) => use(new LoginPage(page)),
	registerPage: async ({ page }, use) => use(new RegisterPage(page)),
	cartPage: async ({ page }, use) => use(new CartPage(page)),
	checkoutPage: async ({ page }, use) => use(new CheckoutPage(page)),
	ordersPage: async ({ page }, use) => use(new OrdersPage(page)),
	orderPage: async ({ page }, use) => use(new OrderDetailsPage(page)),
	adminPage: async ({ page }, use) => use(new AdminPage(page)),

	signedInCustomer: async ({ page, customer }, use) => {
		await injectSession(page, customer);
		await use(customer);
	},

	signedInAdmin: async ({ page, admin }, use) => {
		await injectSession(page, admin);
		await use(admin);
	},

	openBrowserAs: async ({ browser }, use) => {
		const contexts: BrowserContext[] = [];
		await use(async (session) => {
			const context = await browser.newContext({ baseURL: env.baseUrl });
			contexts.push(context);
			const page = await context.newPage();
			await injectSession(page, session);
			return new BookNestPages(page);
		});
		await Promise.all(contexts.map((context) => context.close()));
	},
});

export { expect } from '@playwright/test';
