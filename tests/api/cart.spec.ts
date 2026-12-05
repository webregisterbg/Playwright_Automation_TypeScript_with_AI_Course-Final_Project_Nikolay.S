// The cart through the API: business cases C1-C5, D2-D4 (price rules) and G3/G4 for /api/cart.
import type { Cart } from '../../api/models';
import { expect, test } from '../../fixtures';
import { expectApiError, expectJson } from '../../helpers/api-assertions';
import { AUTH_ERRORS } from '../../test-data/access-control-cases';
import { PROMO_CODES, expectedSummary } from '../../test-data/business-rules';
import { QUANTITY_ERROR, invalidQuantityCases, validQuantityBoundaries } from '../../test-data/quantity-cases';
import { shippingBoundaryCases } from '../../test-data/shipping-boundaries';
import { formatEuro, toCents, toEuros } from '../../helpers/money';

/** Converts the API's euro amounts to the UI format, so they compare with the data tables. */
function summaryAsText(cart: Cart) {
	return {
		subtotal: formatEuro(toCents(cart.subtotal)),
		shipping: cart.shipping === 0 ? 'FREE' : formatEuro(toCents(cart.shipping)),
		total: formatEuro(toCents(cart.total)),
	};
}

test.describe('Cart API', () => {
	test('G1 @edge a new customer has an empty cart that costs nothing (no shipping on an empty cart)', async ({
		customer,
	}) => {
		const cart = await expectJson<Cart>(await customer.api.cart.getCart(), 200);
		expect(cart).toEqual({
			items: [],
			itemCount: 0,
			subtotal: 0,
			discountPercent: 0,
			discount: 0,
			shipping: 0,
			total: 0,
		});
	});

	test('G2 a guest has no cart (401)', async ({ guestApi }) => {
		await expectApiError(await guestApi.cart.getCart(), 401, AUTH_ERRORS.unauthenticated);
		await expectApiError(await guestApi.cart.addItem({ bookId: 1 }), 401, AUTH_ERRORS.unauthenticated);
	});

	test('C1 @smoke adding books returns 201 with lines, item count and exact totals', async ({ customer, books }) => {
		const [first, second] = await books.createMany([{ price: 12.5 }, { price: 7.25 }]);
		if (!first || !second) throw new Error('Book setup failed');

		await expectJson<Cart>(await customer.api.cart.addItem({ bookId: first.id, quantity: 2 }), 201);
		const cart = await expectJson<Cart>(await customer.api.cart.addItem({ bookId: second.id }), 201);

		const expected = expectedSummary([
			{ priceCents: 1250, quantity: 2 },
			{ priceCents: 725, quantity: 1 },
		]);
		expect(cart.items).toEqual([
			{ bookId: first.id, title: first.title, price: 12.5, quantity: 2, lineTotal: 25 },
			{ bookId: second.id, title: second.title, price: 7.25, quantity: 1, lineTotal: 7.25 },
		]);
		expect(cart).toMatchObject({
			itemCount: expected.itemCount,
			subtotal: toEuros(expected.subtotalCents),
			shipping: toEuros(expected.shippingCents),
			total: toEuros(expected.totalCents),
		});
	});

	test('C1 adding the same book again increases its quantity instead of adding a line', async ({ customer, books }) => {
		const book = await books.create();
		await expectJson<Cart>(await customer.api.cart.addItem({ bookId: book.id, quantity: 2 }), 201);
		const cart = await expectJson<Cart>(await customer.api.cart.addItem({ bookId: book.id, quantity: 3 }), 201);

		expect(cart.items).toHaveLength(1);
		expect(cart.items[0]).toMatchObject({ bookId: book.id, quantity: 5 });
		expect(cart.itemCount).toBe(5);
	});

	test('C1 @edge quantity defaults to 1 when it is not sent', async ({ customer, books }) => {
		const book = await books.create();
		const cart = await expectJson<Cart>(await customer.api.cart.addItem({ bookId: book.id }), 201);
		expect(cart.items[0]?.quantity).toBe(1);
	});

	test('C2 changing a quantity recalculates the line total and the summary', async ({ customer, books, shop }) => {
		const [first, second] = await books.createMany([{ price: 12.5 }, { price: 7.25 }]);
		if (!first || !second) throw new Error('Book setup failed');
		await shop.fillCart(customer, [{ book: first }, { book: second }]);

		const cart = await expectJson<Cart>(await customer.api.cart.updateQuantity(first.id, 4), 200);

		const expected = expectedSummary([
			{ priceCents: 1250, quantity: 4 },
			{ priceCents: 725, quantity: 1 },
		]);
		expect(cart.items.find((item) => item.bookId === first.id)).toMatchObject({ quantity: 4, lineTotal: 50 });
		expect(cart).toMatchObject({
			itemCount: 5,
			subtotal: toEuros(expected.subtotalCents),
			shipping: 0,
			total: toEuros(expected.totalCents),
		});
	});

	test('C2 @edge the cart always shows the current book price', async ({ admin, customer, books, shop }) => {
		const book = await books.create({ price: 10 });
		await shop.fillCart(customer, [{ book, quantity: 2 }]);

		await expectJson(await admin.api.books.update(book.id, { price: 12 }), 200);

		const cart = await shop.getCart(customer);
		expect(cart.items[0]).toMatchObject({ price: 12, lineTotal: 24 });
	});

	test('C3 removing a book returns the updated cart; removing it again returns 404', async ({ customer, books, shop }) => {
		const [removed, kept] = await books.createMany([{}, {}]);
		if (!removed || !kept) throw new Error('Book setup failed');
		await shop.fillCart(customer, [{ book: removed }, { book: kept }]);

		const cart = await expectJson<Cart>(await customer.api.cart.removeItem(removed.id), 200);
		expect(cart.items.map((item) => item.bookId)).toEqual([kept.id]);

		await expectApiError(await customer.api.cart.removeItem(removed.id), 404, `Book ${removed.id} is not in the cart`);
	});

	test('C3 @edge removing the last book leaves an empty cart with total €0.00', async ({ customer, books, shop }) => {
		const book = await books.create();
		await shop.fillCart(customer, [{ book }]);

		const cart = await expectJson<Cart>(await customer.api.cart.removeItem(book.id), 200);
		expect(cart).toMatchObject({ items: [], itemCount: 0, subtotal: 0, shipping: 0, total: 0 });
	});

	test.describe('C4 quantity and stock limits', () => {
		for (const { name, quantity } of invalidQuantityCases) {
			test(`C4 @edge adding ${name} is rejected with 400`, async ({ customer, books }) => {
				const book = await books.create();
				await expectApiError(await customer.api.cart.addItem({ bookId: book.id, quantity }), 400, QUANTITY_ERROR);
				expect((await expectJson<Cart>(await customer.api.cart.getCart(), 200)).items).toEqual([]);
			});

			test(`C4 @edge changing the quantity to ${name} is rejected with 400`, async ({ customer, books, shop }) => {
				const book = await books.create();
				await shop.fillCart(customer, [{ book, quantity: 2 }]);
				await expectApiError(await customer.api.cart.updateQuantity(book.id, quantity), 400, QUANTITY_ERROR);
				expect((await shop.getCart(customer)).items[0]?.quantity).toBe(2);
			});
		}

		for (const quantity of validQuantityBoundaries) {
			test(`C4 @edge a quantity of ${quantity} is accepted`, async ({ customer, books }) => {
				const book = await books.create({ stock: 20 });
				const cart = await expectJson<Cart>(await customer.api.cart.addItem({ bookId: book.id, quantity }), 201);
				expect(cart.items[0]?.quantity).toBe(quantity);
			});
		}

		test('C4 @edge the limit of 10 applies to the total of one book: 6 + 5 is rejected', async ({ customer, books, shop }) => {
			const book = await books.create({ stock: 20 });
			await shop.fillCart(customer, [{ book, quantity: 6 }]);

			await expectApiError(await customer.api.cart.addItem({ bookId: book.id, quantity: 5 }), 400, QUANTITY_ERROR);
			expect((await shop.getCart(customer)).items[0]?.quantity).toBe(6);
		});

		test('C4 more copies than in stock is rejected with 409 "Only N left"', async ({ customer, books }) => {
			const book = await books.create({ stock: 3 });
			await expectApiError(
				await customer.api.cart.addItem({ bookId: book.id, quantity: 4 }),
				409,
				`Only 3 left in stock for "${book.title}"`,
			);
		});

		test('C4 @edge exactly the stock is accepted, one more through PATCH is rejected', async ({ customer, books }) => {
			const book = await books.create({ stock: 3 });
			await expectJson<Cart>(await customer.api.cart.addItem({ bookId: book.id, quantity: 3 }), 201);
			await expectApiError(
				await customer.api.cart.updateQuantity(book.id, 4),
				409,
				`Only 3 left in stock for "${book.title}"`,
			);
		});

		test('C4 @edge adding in two steps cannot exceed the stock', async ({ customer, books, shop }) => {
			const book = await books.create({ stock: 3 });
			await shop.fillCart(customer, [{ book, quantity: 2 }]);
			await expectApiError(
				await customer.api.cart.addItem({ bookId: book.id, quantity: 2 }),
				409,
				`Only 3 left in stock for "${book.title}"`,
			);
		});

		test('B6 an out-of-stock book cannot be added (409)', async ({ customer, books }) => {
			const book = await books.create({ stock: 0 });
			await expectApiError(await customer.api.cart.addItem({ bookId: book.id }), 409, `"${book.title}" is out of stock`);
		});

		test('G4 adding an unknown book returns 404', async ({ customer }) => {
			await expectApiError(await customer.api.cart.addItem({ bookId: 999_999 }), 404, 'Book 999999 not found');
		});

		test('G4 changing a book that is not in the cart returns 404', async ({ customer, books }) => {
			const book = await books.create();
			await expectApiError(await customer.api.cart.updateQuantity(book.id, 2), 404, `Book ${book.id} is not in the cart`);
		});
	});

	test('C5 @smoke carts are per customer: A adding or removing never changes B', async ({ createCustomer, books, shop }) => {
		const [alice, bob] = await Promise.all([createCustomer(), createCustomer()]);
		if (!alice || !bob) throw new Error('Customer setup failed');
		const [aliceBook, bobBook] = await books.createMany([{}, {}]);
		if (!aliceBook || !bobBook) throw new Error('Book setup failed');
		await shop.fillCart(bob, [{ book: bobBook, quantity: 2 }]);

		await shop.fillCart(alice, [{ book: aliceBook, quantity: 3 }]);
		await expectApiError(await alice.api.cart.removeItem(bobBook.id), 404, `Book ${bobBook.id} is not in the cart`);
		await expectApiError(await alice.api.cart.updateQuantity(bobBook.id, 1), 404, `Book ${bobBook.id} is not in the cart`);

		const bobCart = await shop.getCart(bob);
		expect(bobCart.items).toEqual([expect.objectContaining({ bookId: bobBook.id, quantity: 2 })]);
		expect(bobCart.itemCount).toBe(2);
	});

	test.describe('D2-D4 price rules on the cart', () => {
		for (const { name, bookPrice, expected } of shippingBoundaryCases) {
			test(`D2 ${name} (${formatEuro(toCents(bookPrice))})`, async ({ customer, books, shop }) => {
				const book = await books.create({ price: bookPrice });
				const cart = await shop.fillCart(customer, [{ book }]);
				expect(summaryAsText(cart)).toEqual({
					subtotal: expected.subtotal,
					shipping: expected.shipping,
					total: expected.total,
				});
			});
		}

		test('D3 a valid promo code in any letter case gives its discount', async ({ customer, books, shop }) => {
			const book = await books.create({ price: 20 });
			await shop.fillCart(customer, [{ book }]);

			const cart = await shop.getCart(customer, 'welcome10');
			expect(cart).toMatchObject({ discountPercent: PROMO_CODES.WELCOME10, discount: 2, subtotal: 20, shipping: 4.99, total: 22.99 });
		});

		test('D3 @edge a promo code with surrounding spaces is accepted', async ({ customer, books, shop }) => {
			const book = await books.create({ price: 20 });
			await shop.fillCart(customer, [{ book }]);
			expect((await shop.getCart(customer, '  bookworm20  ')).discountPercent).toBe(PROMO_CODES.BOOKWORM20);
		});

		test('D3 an unknown promo code is rejected with 400', async ({ customer, books, shop }) => {
			const book = await books.create();
			await shop.fillCart(customer, [{ book }]);
			await expectApiError(await customer.api.cart.getCart('SAVE99'), 400, 'Promo code is not valid');
		});

		test('D4 a discount that takes a €50.00 cart below the threshold brings shipping back', async ({
			customer,
			books,
			shop,
		}) => {
			const book = await books.create({ price: 50 });
			await shop.fillCart(customer, [{ book }]);

			expect(await shop.getCart(customer)).toMatchObject({ subtotal: 50, discount: 0, shipping: 0, total: 50 });
			expect(await shop.getCart(customer, 'BOOKWORM20')).toMatchObject({
				subtotal: 50,
				discountPercent: 20,
				discount: 10,
				shipping: 4.99,
				total: 44.99,
			});
		});

		test('D4 @edge a discount that keeps the cart at or above €50.00 keeps free shipping', async ({
			customer,
			books,
			shop,
		}) => {
			const book = await books.create({ price: 62.5 });
			await shop.fillCart(customer, [{ book }]);
			// 62.50 - 20% = 50.00 -> exactly the threshold -> still free.
			expect(await shop.getCart(customer, 'BOOKWORM20')).toMatchObject({ discount: 12.5, shipping: 0, total: 50 });
		});

		test('D3 @edge the discount is rounded to the cent: 10% of €10.05 is €1.01', async ({ customer, books, shop }) => {
			const book = await books.create({ price: 10.05 });
			await shop.fillCart(customer, [{ book }]);

			const expected = expectedSummary([{ priceCents: 1005, quantity: 1 }], PROMO_CODES.WELCOME10);
			expect(expected).toMatchObject({ discountCents: 101, totalCents: 1403 });
			expect(await shop.getCart(customer, 'WELCOME10')).toMatchObject({
				subtotal: 10.05,
				discount: toEuros(expected.discountCents),
				shipping: 4.99,
				total: toEuros(expected.totalCents),
			});
		});
	});
});
