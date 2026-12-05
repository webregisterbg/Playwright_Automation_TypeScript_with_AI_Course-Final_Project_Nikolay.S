// Authentication, authorization and data exposure: business cases F5 (API), G2, G5 and E4,
// plus token handling, IDOR and mass assignment checks.
import { randomUUID } from 'node:crypto';
import type { Book, LoginResponse, Order, User } from '../../api/models';
import type { BookNestApi } from '../../api/BookNestApi';
import { expect, test } from '../../fixtures';
import { containsSecret, expectApiError, expectJson } from '../../helpers/api-assertions';
import { AUTH_ERRORS, adminBookActions, type AdminBookAction } from '../../test-data/access-control-cases';
import { buildBook, buildCustomer } from '../../test-data/factories';

/** Calls one admin-only book endpoint as the given identity. */
function callAdminAction(api: BookNestApi, action: AdminBookAction, bookId: number) {
	switch (action) {
		case 'create':
			return api.books.create(buildBook());
		case 'update':
			return api.books.update(bookId, { stock: 0, price: 0.5 });
		case 'delete':
			return api.books.remove(bookId);
	}
}

test.describe('Access control @security', () => {
	test.describe('G2 / F5 admin-only book endpoints', () => {
		for (const { action, description } of adminBookActions) {
			test(`G2 a guest gets 401 on ${description} and nothing changes`, async ({ guestApi, books }) => {
				const book = await books.create();
				await expectApiError(await callAdminAction(guestApi, action, book.id), 401, AUTH_ERRORS.unauthenticated);
				expect(await books.get(book.id)).toEqual(book);
			});

			test(`F5 / G2 a customer gets 403 on ${description} and nothing changes`, async ({ customer, books }) => {
				const book = await books.create();
				await expectApiError(await callAdminAction(customer.api, action, book.id), 403, AUTH_ERRORS.notAdmin);
				expect(await books.get(book.id)).toEqual(book);
			});
		}

		test('G2 @edge authentication is checked before validation: a guest with an invalid body still gets 401', async ({
			guestApi,
		}) => {
			await expectApiError(await guestApi.books.create({}), 401, AUTH_ERRORS.unauthenticated);
		});
	});

	test.describe('Tokens', () => {
		const badAuthorizationHeaders = [
			{ name: 'a random (forged) token', header: () => `Bearer ${randomUUID()}` },
			{ name: 'the word Bearer without a token', header: () => 'Bearer ' },
			{ name: 'an empty header', header: () => '' },
			{ name: 'a SQL injection attempt', header: () => "Bearer ' OR '1'='1" },
		];

		for (const { name, header } of badAuthorizationHeaders) {
			test(`G2 ${name} is rejected with 401`, async ({ guestApi }) => {
				await expectApiError(await guestApi.auth.meWithAuthorization(header()), 401, AUTH_ERRORS.unauthenticated);
			});
		}

		test('G2 a valid token with the wrong scheme (Basic) is rejected with 401', async ({ guestApi, customer }) => {
			const response = await guestApi.auth.meWithAuthorization(`Basic ${customer.token}`);
			await expectApiError(response, 401, AUTH_ERRORS.unauthenticated);
		});

		test('A5 a token of a logged-out session cannot be reused', async ({ guestApi, customer }) => {
			await customer.api.auth.logout();
			await expectApiError(
				await guestApi.auth.meWithAuthorization(`Bearer ${customer.token}`),
				401,
				AUTH_ERRORS.unauthenticated,
			);
		});

		test('every login creates a new, unpredictable token', async ({ guestApi, customer }) => {
			const tokens = new Set<string>([customer.token]);
			for (let i = 0; i < 3; i++) {
				const login = await expectJson<LoginResponse>(await guestApi.auth.login(customer.credentials), 200);
				tokens.add(login.token);
			}
			expect(tokens.size).toBe(4);
		});
	});

	test.describe('G5 no password in any response', () => {
		test('G5 register, login and /me never return the password', async ({ guestApi }) => {
			const input = buildCustomer();

			const registered = await expectJson<User>(await guestApi.auth.register(input), 201);
			const login = await expectJson<LoginResponse>(
				await guestApi.auth.login({ email: input.email, password: input.password }),
				200,
			);
			const me = await expectJson<User>(await guestApi.auth.meWithAuthorization(`Bearer ${login.token}`), 200);

			for (const body of [registered, login, me]) {
				expect(containsSecret(body, input.password), JSON.stringify(body)).toBe(false);
			}
		});

		test('G5 orders and carts never contain user secrets', async ({ customer, books, shop }) => {
			const book = await books.create();
			await shop.fillCart(customer, [{ book }]);
			const cart = await shop.getCart(customer);
			const order = await shop.placeOrder(customer, [{ book }]);
			const orders = await expectJson<Order[]>(await customer.api.orders.list(), 200);

			for (const body of [cart, order, orders]) {
				expect(containsSecret(body, customer.credentials.password)).toBe(false);
			}
		});
	});

	test.describe('E4 IDOR: guessing other ids', () => {
		test('E4 a customer cannot read or cancel neighbouring order ids', async ({ customer, createCustomer, books, shop }) => {
			const victim = await createCustomer();
			const book = await books.create();
			const victimOrder = await shop.placeOrder(victim, [{ book }]);
			const ownOrder = await shop.placeOrder(customer, [{ book }]);

			// The victim's order and the ids right next to mine: none of them belongs to me.
			for (const id of new Set([victimOrder.id, ownOrder.id - 1, ownOrder.id + 1])) {
				await expectApiError(await customer.api.orders.getById(id), 404, `Order ${id} not found`);
			}
			await expectApiError(await customer.api.orders.cancel(victimOrder.id), 404, `Order ${victimOrder.id} not found`);
			expect((await shop.getOrder(victim, victimOrder.id)).status).toBe('placed');
		});
	});

	test.describe('Mass assignment', () => {
		test('registering with role "admin" still creates a customer without admin rights', async ({ guestApi, request }) => {
			const input = buildCustomer();
			const user = await expectJson<User>(await guestApi.auth.register({ ...input, role: 'admin', id: 1 }), 201);
			expect(user.role).toBe('customer');
			expect(user.id).not.toBe(1);

			const login = await expectJson<LoginResponse>(
				await guestApi.auth.login({ email: input.email, password: input.password }),
				200,
			);
			const response = await request.post('/api/books', {
				headers: { Authorization: `Bearer ${login.token}` },
				data: buildBook(),
			});
			await expectApiError(response, 403, AUTH_ERRORS.notAdmin);
		});

		test('a new book ignores a client-sent id, rating and inStock', async ({ admin, books, guestApi }) => {
			const original = await expectJson<Book>(await guestApi.books.getById(1), 200);

			const response = await admin.api.books.create({ ...buildBook({ stock: 0 }), id: 1, rating: 5, inStock: true });
			const created = await expectJson<Book>(response, 201);
			books.track(created.id);

			expect(created.id).not.toBe(1);
			expect(created).toMatchObject({ rating: 0, inStock: false });
			expect(await expectJson<Book>(await guestApi.books.getById(1), 200)).toEqual(original);
		});

		test('PATCH cannot change the rating or the id of a book', async ({ admin, books }) => {
			const book = await books.create();
			const updated = await expectJson<Book>(await admin.api.books.update(book.id, { rating: 5, id: 999 }), 200);
			expect(updated).toEqual(book);
		});
	});
});
