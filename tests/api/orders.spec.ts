// Checkout and orders through the API: business cases D1, D3, D5, D6, E1-E4 and G1/G3/G4.
import type { Cart, Order } from '../../api/models';
import { expect, test } from '../../fixtures';
import { expectApiError, expectJson } from '../../helpers/api-assertions';
import { AUTH_ERRORS } from '../../test-data/access-control-cases';
import { PROMO_CODES, expectedSummary } from '../../test-data/business-rules';
import {
	CHECKOUT_ERRORS,
	invalidShippingApiCases,
	invalidShippingUiCases,
} from '../../test-data/checkout-validation-cases';
import { buildShipping } from '../../test-data/factories';
import { toEuros } from '../../helpers/money';

test.describe('Orders API', () => {
	test('D1 / G1 @smoke placing an order returns 201, a Location header and the full order', async ({
		customer,
		books,
		shop,
	}) => {
		const [first, second] = await books.createMany([{ price: 12.5 }, { price: 7.25 }]);
		if (!first || !second) throw new Error('Book setup failed');
		await shop.fillCart(customer, [{ book: first, quantity: 2 }, { book: second }]);
		const shipping = buildShipping();

		const response = await customer.api.orders.place({ shipping });
		const order = await expectJson<Order>(response, 201);
		shop.trackOrder(customer, order.id);

		const expected = expectedSummary([
			{ priceCents: 1250, quantity: 2 },
			{ priceCents: 725, quantity: 1 },
		]);
		expect(order).toEqual({
			id: expect.any(Number),
			userId: customer.user.id,
			status: 'placed',
			createdAt: expect.any(String),
			shippingAddress: shipping,
			promoCode: null,
			items: [
				{ bookId: first.id, title: first.title, price: 12.5, quantity: 2, lineTotal: 25 },
				{ bookId: second.id, title: second.title, price: 7.25, quantity: 1, lineTotal: 7.25 },
			],
			subtotal: toEuros(expected.subtotalCents),
			discountPercent: 0,
			discount: 0,
			shipping: toEuros(expected.shippingCents),
			total: toEuros(expected.totalCents),
		});
		expect(Number.isNaN(Date.parse(order.createdAt))).toBe(false);

		const location = response.headers()['location'];
		expect(location).toBe(`/api/orders/${order.id}`);
		expect(await expectJson<Order>(await customer.api.orders.getByLocation(location as string), 200)).toEqual(order);
	});

	test('D6 @smoke after ordering the cart is empty and the stock went down', async ({ customer, books, shop }) => {
		const book = await books.create({ stock: 10 });
		await shop.placeOrder(customer, [{ book, quantity: 3 }]);

		const cart = await expectJson<Cart>(await customer.api.cart.getCart(), 200);
		expect(cart).toMatchObject({ items: [], itemCount: 0, total: 0 });
		expect(await books.get(book.id)).toMatchObject({ stock: 7, inStock: true });
	});

	test('D6 @edge ordering the last copies makes the book out of stock', async ({ customer, books, shop }) => {
		const book = await books.create({ stock: 2 });
		await shop.placeOrder(customer, [{ book, quantity: 2 }]);
		expect(await books.get(book.id)).toMatchObject({ stock: 0, inStock: false });
	});

	test('D1 @edge the order keeps the price paid, even when the book price changes later', async ({
		admin,
		customer,
		books,
		shop,
	}) => {
		const book = await books.create({ price: 10 });
		const order = await shop.placeOrder(customer, [{ book }]);

		await expectJson(await admin.api.books.update(book.id, { price: 99 }), 200);

		expect((await shop.getOrder(customer, order.id)).items[0]).toMatchObject({ price: 10, lineTotal: 10 });
	});

	test('D1 @edge shipping details are stored trimmed', async ({ customer, books, shop }) => {
		const book = await books.create();
		const order = await shop.placeOrder(customer, [{ book }], {
			shipping: { fullName: '  Ana Test  ', address: '  1 Main St  ', city: '  Plovdiv ', postcode: ' 4000 ' },
		});
		expect(order.shippingAddress).toEqual({ fullName: 'Ana Test', address: '1 Main St', city: 'Plovdiv', postcode: '4000' });
	});

	test.describe('D3 promo codes at checkout', () => {
		test('D3 a valid code is applied and stored in upper case', async ({ customer, books, shop }) => {
			const book = await books.create({ price: 30 });
			const order = await shop.placeOrder(customer, [{ book, quantity: 2 }], { promoCode: '  bookworm20 ' });

			const expected = expectedSummary([{ priceCents: 3000, quantity: 2 }], PROMO_CODES.BOOKWORM20);
			expect(order).toMatchObject({
				promoCode: 'BOOKWORM20',
				discountPercent: 20,
				subtotal: 60,
				discount: toEuros(expected.discountCents),
				shipping: toEuros(expected.shippingCents),
				total: toEuros(expected.totalCents),
			});
		});

		test('D3 an unknown code is rejected with 400; nothing is ordered and the cart is kept', async ({
			customer,
			books,
			shop,
		}) => {
			const book = await books.create({ stock: 5 });
			await shop.fillCart(customer, [{ book }]);

			const response = await customer.api.orders.place({ shipping: buildShipping(), promoCode: 'FREEBOOKS' });

			await expectApiError(response, 400, 'Promo code is not valid');
			expect((await shop.getCart(customer)).items).toHaveLength(1);
			expect((await books.get(book.id)).stock).toBe(5);
			expect(await expectJson<Order[]>(await customer.api.orders.list(), 200)).toEqual([]);
		});

		test('D3 @edge an empty promo code means no discount', async ({ customer, books, shop }) => {
			const book = await books.create({ price: 20 });
			const order = await shop.placeOrder(customer, [{ book }], { promoCode: '' });
			expect(order).toMatchObject({ promoCode: null, discount: 0, total: 24.99 });
		});
	});

	test.describe('D5 shipping validation', () => {
		for (const { name, overrides, expectedError } of [...invalidShippingUiCases, ...invalidShippingApiCases]) {
			test(`D5 rejects ${name} with "${expectedError}" and keeps the cart`, async ({ customer, books, shop }) => {
				const book = await books.create();
				await shop.fillCart(customer, [{ book }]);

				const response = await customer.api.orders.place({ shipping: buildShipping(overrides) });
				if (response.status() === 201) shop.trackOrder(customer, ((await response.json()) as Order).id);

				await expectApiError(response, 400, expectedError);
				expect((await shop.getCart(customer)).items).toHaveLength(1);
			});
		}

		test('D5 @edge missing shipping details report every field at once', async ({ customer, books, shop }) => {
			const book = await books.create();
			await shop.fillCart(customer, [{ book }]);
			await expectApiError(await customer.api.orders.place({}), 400, Object.values(CHECKOUT_ERRORS).join('; '));
		});

		test('D5 @edge shipping that is not an object is rejected', async ({ customer, books, shop }) => {
			const book = await books.create();
			await shop.fillCart(customer, [{ book }]);
			await expectApiError(
				await customer.api.orders.place({ shipping: 'Sofia' }),
				400,
				'Shipping details must be a JSON object',
			);
		});

		test('D5 @edge a postcode sent as a number is rejected (it must be a string of 4 digits)', async ({
			customer,
			books,
			shop,
		}) => {
			const book = await books.create();
			await shop.fillCart(customer, [{ book }]);
			const response = await customer.api.orders.place({ shipping: { ...buildShipping(), postcode: 1000 } });
			await expectApiError(response, 400, CHECKOUT_ERRORS.postcode);
		});
	});

	test('G3 an empty cart cannot be ordered', async ({ customer }) => {
		await expectApiError(await customer.api.orders.place({ shipping: buildShipping() }), 400, 'Your cart is empty');
	});

	test('D6 @edge stock is checked again at checkout: 409 when the stock dropped after adding to the cart', async ({
		admin,
		customer,
		books,
		shop,
	}) => {
		const book = await books.create({ stock: 5 });
		await shop.fillCart(customer, [{ book, quantity: 2 }]);
		await expectJson(await admin.api.books.update(book.id, { stock: 1 }), 200);

		const response = await customer.api.orders.place({ shipping: buildShipping() });

		await expectApiError(response, 409, `Only 1 left in stock for "${book.title}"`);
		expect((await shop.getCart(customer)).items[0]?.quantity).toBe(2);
		expect((await books.get(book.id)).stock).toBe(1);
	});

	test.describe('E1 order history', () => {
		test('E1 @smoke "my orders" lists only my orders, newest first', async ({ customer, createCustomer, books, shop }) => {
			const other = await createCustomer();
			const book = await books.create();
			const older = await shop.placeOrder(customer, [{ book }]);
			const otherOrder = await shop.placeOrder(other, [{ book }]);
			const newer = await shop.placeOrder(customer, [{ book, quantity: 2 }]);

			const orders = await expectJson<Order[]>(await customer.api.orders.list(), 200);

			expect(orders.map((order) => order.id)).toEqual([newer.id, older.id]);
			expect(orders.map((order) => order.id)).not.toContain(otherOrder.id);
			expect(orders[0]).toMatchObject({ status: 'placed', total: newer.total });
		});

		test('E1 @edge a new customer has no orders', async ({ customer }) => {
			expect(await expectJson<Order[]>(await customer.api.orders.list(), 200)).toEqual([]);
		});
	});

	test.describe('E2 / E3 cancelling', () => {
		test('E2 @smoke cancelling sets the status to cancelled and puts the books back in stock', async ({
			customer,
			books,
			shop,
		}) => {
			const book = await books.create({ stock: 10 });
			const order = await shop.placeOrder(customer, [{ book, quantity: 4 }]);
			expect((await books.get(book.id)).stock).toBe(6);

			const cancelled = await expectJson<Order>(await customer.api.orders.cancel(order.id), 200);

			expect(cancelled).toEqual({ ...order, status: 'cancelled' });
			expect((await books.get(book.id)).stock).toBe(10);
			expect((await shop.getOrder(customer, order.id)).status).toBe('cancelled');
		});

		test('E3 a cancelled order cannot be cancelled again (409) and stock is not restored twice', async ({
			customer,
			books,
			shop,
		}) => {
			const book = await books.create({ stock: 10 });
			const order = await shop.placeOrder(customer, [{ book, quantity: 4 }]);
			await expectJson<Order>(await customer.api.orders.cancel(order.id), 200);

			await expectApiError(await customer.api.orders.cancel(order.id), 409, `Order ${order.id} is already cancelled`);
			expect((await books.get(book.id)).stock).toBe(10);
		});

		test('E2 @edge cancelling an order of a book that was deleted still works', async ({ admin, customer, books, shop }) => {
			const book = await books.create();
			const order = await shop.placeOrder(customer, [{ book }]);
			await admin.api.books.remove(book.id);

			const cancelled = await expectJson<Order>(await customer.api.orders.cancel(order.id), 200);
			expect(cancelled.status).toBe('cancelled');
		});
	});

	test.describe('E4 access to orders', () => {
		test('E4 @smoke another customer gets 404 for my order, on read and on cancel', async ({
			customer,
			createCustomer,
			books,
			shop,
		}) => {
			const intruder = await createCustomer();
			const book = await books.create();
			const order = await shop.placeOrder(customer, [{ book }]);

			await expectApiError(await intruder.api.orders.getById(order.id), 404, `Order ${order.id} not found`);
			await expectApiError(await intruder.api.orders.cancel(order.id), 404, `Order ${order.id} not found`);
			expect((await shop.getOrder(customer, order.id)).status).toBe('placed');
		});

		test('E4 @edge the admin can read any customer order', async ({ admin, customer, books, shop }) => {
			const book = await books.create();
			const order = await shop.placeOrder(customer, [{ book }]);
			expect(await expectJson<Order>(await admin.api.orders.getById(order.id), 200)).toEqual(order);
		});

		test('G2 a guest gets 401 for orders', async ({ guestApi }) => {
			await expectApiError(await guestApi.orders.list(), 401, AUTH_ERRORS.unauthenticated);
			await expectApiError(await guestApi.orders.getById(1001), 401, AUTH_ERRORS.unauthenticated);
			await expectApiError(await guestApi.orders.place({ shipping: buildShipping() }), 401, AUTH_ERRORS.unauthenticated);
		});

		test('G4 an unknown order id returns 404', async ({ customer }) => {
			await expectApiError(await customer.api.orders.getById(999_999), 404, 'Order 999999 not found');
			await expectApiError(await customer.api.orders.cancel(999_999), 404, 'Order 999999 not found');
		});
	});
});
