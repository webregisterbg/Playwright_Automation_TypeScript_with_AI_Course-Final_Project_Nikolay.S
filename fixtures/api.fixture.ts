// API-level fixtures: ready-made identities, typed clients, fresh data and automatic cleanup.
// Tests ask for what they need, e.g. `async ({ customer, books, shop }) => ...`.
import { test as base } from '@playwright/test';
import { BookNestApi } from '../api/BookNestApi';
import type { RegisterInput } from '../api/models';
import { accounts, env } from '../config/env';
import { BookFactory } from './support/BookFactory';
import { logIn, registerCustomer, type Session } from './support/sessions';
import { ShopHelper } from './support/ShopHelper';
import { TestDataRegistry } from './support/TestDataRegistry';

interface ApiWorkerFixtures {
	/** The admin logs in ONCE per worker; every test of that worker reuses the token. */
	adminLogin: Pick<Session, 'token' | 'user' | 'credentials'>;
}

export interface ApiFixtures {
	/** Clients without a token: what an anonymous visitor can do. */
	guestApi: BookNestApi;
	/** The admin (worker-scoped token), with clients bound to this test's request context. */
	admin: Session;
	/** A brand-new customer, registered and logged in through the API for this test only. */
	customer: Session;
	/** Creates more fresh customers, e.g. to prove that customers cannot see each other's data. */
	createCustomer: (overrides?: Partial<RegisterInput>) => Promise<Session>;
	/** Everything this test created; cleaned up after the test. */
	testData: TestDataRegistry;
	/** Fresh books owned by this test. */
	books: BookFactory;
	/** Cart and order setup through the API. */
	shop: ShopHelper;
}

export const test = base.extend<ApiFixtures, ApiWorkerFixtures>({
	adminLogin: [
		async ({ playwright }, use) => {
			const request = await playwright.request.newContext({ baseURL: env.baseUrl });
			const session = await logIn(request, accounts.admin);
			await use({ token: session.token, user: session.user, credentials: session.credentials });
			// Log the worker's admin session out, so no valid token outlives the run.
			await session.api.auth.logout();
			await request.dispose();
		},
		{ scope: 'worker' },
	],

	guestApi: async ({ request }, use) => {
		await use(new BookNestApi(request));
	},

	admin: async ({ request, adminLogin }, use) => {
		await use({ ...adminLogin, api: new BookNestApi(request, adminLogin.token) });
	},

	customer: async ({ request }, use) => {
		await use(await registerCustomer(request));
	},

	createCustomer: async ({ request }, use) => {
		await use((overrides) => registerCustomer(request, overrides));
	},

	testData: async ({ admin }, use) => {
		const registry = new TestDataRegistry();
		await use(registry);
		await registry.cleanUp(admin.api.books);
	},

	books: async ({ admin, testData }, use) => {
		await use(new BookFactory(admin.api.books, testData));
	},

	shop: async ({ testData }, use) => {
		await use(new ShopHelper(testData));
	},
});

export { expect } from '@playwright/test';
export type { Session } from './support/sessions';
