// API response times and behaviour under concurrent load. Results are attached to the HTML
// report as JSON, so they can be compared between runs. Budgets live in config/env.ts.
import type { APIResponse } from '@playwright/test';
import type { Cart, Order } from '../../api/models';
import { performanceBudgets } from '../../config/env';
import { expect, test } from '../../fixtures';
import { expectApiError, expectJson } from '../../helpers/api-assertions';
import { latencyReport, timed, type LatencyReport } from '../../helpers/stats';
import { buildShipping } from '../../test-data/factories';

const SAMPLES = 20;

test.describe('API performance @performance', () => {
	test('response times of the main read endpoints stay within budget', async ({ guestApi, customer }, testInfo) => {
		const endpoints: { name: string; call: () => Promise<APIResponse> }[] = [
			{ name: 'GET /api/health', call: () => guestApi.system.health() },
			{ name: 'GET /api/books', call: () => guestApi.books.list() },
			{ name: 'GET /api/books?search&genre&sort', call: () => guestApi.books.list({ search: 'the', genre: 'Fiction', sort: 'price-desc' }) },
			{ name: 'GET /api/cart', call: () => customer.api.cart.getCart() },
		];

		const reports: LatencyReport[] = [];
		for (const { name, call } of endpoints) {
			await call(); // warm-up, not measured
			const samples: number[] = [];
			for (let i = 0; i < SAMPLES; i++) {
				const { result, ms } = await timed(call);
				expect(result.status(), name).toBe(200);
				samples.push(ms);
			}
			reports.push(latencyReport(name, samples));
		}
		await testInfo.attach('api-latency.json', { body: JSON.stringify(reports, null, 2), contentType: 'application/json' });

		for (const report of reports) {
			expect.soft(report.medianMs, `${report.name} median`).toBeLessThanOrEqual(performanceBudgets.apiMedianMs);
			expect.soft(report.p95Ms, `${report.name} p95`).toBeLessThanOrEqual(performanceBudgets.apiP95Ms);
		}
	});

	test('50 parallel catalog requests all succeed within budget', async ({ guestApi }, testInfo) => {
		const { result: responses, ms } = await timed(() =>
			Promise.all(Array.from({ length: 50 }, () => guestApi.books.list())),
		);
		await testInfo.attach('parallel-catalog.json', {
			body: JSON.stringify({ requests: responses.length, totalMs: Math.round(ms) }),
			contentType: 'application/json',
		});

		expect(responses.map((response) => response.status())).toEqual(Array(50).fill(200));
		expect(ms).toBeLessThanOrEqual(performanceBudgets.concurrentBatchMs);
	});

	test('no lost updates: 5 parallel "add 2 copies" requests of one customer give exactly 10', async ({
		customer,
		books,
	}) => {
		const book = await books.create({ stock: 20 });

		const responses = await Promise.all(
			Array.from({ length: 5 }, () => customer.api.cart.addItem({ bookId: book.id, quantity: 2 })),
		);

		expect(responses.map((response) => response.status())).toEqual([201, 201, 201, 201, 201]);
		const cart = await expectJson<Cart>(await customer.api.cart.getCart(), 200);
		expect(cart.items).toEqual([expect.objectContaining({ bookId: book.id, quantity: 10 })]);
		// The limit of 10 per book still holds after the parallel burst.
		await expectApiError(
			await customer.api.cart.addItem({ bookId: book.id, quantity: 1 }),
			400,
			'Quantity must be a whole number from 1 to 10',
		);
	});

	test('no overselling: 5 customers order the last copy at the same time, exactly one succeeds', async ({
		createCustomer,
		books,
		shop,
	}, testInfo) => {
		const book = await books.create({ stock: 1 });
		const buyers = await Promise.all(Array.from({ length: 5 }, () => createCustomer()));
		for (const buyer of buyers) await shop.fillCart(buyer, [{ book }]);

		const { result: responses, ms } = await timed(() =>
			Promise.all(buyers.map((buyer) => buyer.api.orders.place({ shipping: buildShipping() }))),
		);

		const statuses = responses.map((response) => response.status());
		for (const [index, buyer] of buyers.entries()) {
			const response = responses[index];
			if (response?.status() === 201) shop.trackOrder(buyer, ((await response.json()) as Order).id);
		}
		await testInfo.attach('last-copy-race.json', {
			body: JSON.stringify({ statuses, totalMs: Math.round(ms) }),
			contentType: 'application/json',
		});

		expect([...statuses].sort()).toEqual([201, 409, 409, 409, 409]);
		for (const response of responses.filter((r) => r.status() === 409)) {
			expect(await response.json()).toEqual({ error: `"${book.title}" is out of stock` });
		}
		expect(await books.get(book.id)).toMatchObject({ stock: 0, inStock: false });
	});

	test('parallel carts of 10 customers do not reserve stock or affect each other', async ({ createCustomer, books }) => {
		const book = await books.create({ stock: 20 });
		const buyers = await Promise.all(Array.from({ length: 10 }, () => createCustomer()));

		const responses = await Promise.all(
			buyers.map((buyer) => buyer.api.cart.addItem({ bookId: book.id, quantity: 2 })),
		);

		expect(responses.map((response) => response.status())).toEqual(Array(10).fill(201));
		for (const buyer of buyers) {
			const cart = await expectJson<Cart>(await buyer.api.cart.getCart(), 200);
			expect(cart.items).toEqual([expect.objectContaining({ bookId: book.id, quantity: 2 })]);
		}
		// Stock only goes down when an order is placed, not when books are put in a cart.
		expect((await books.get(book.id)).stock).toBe(20);
	});
});
