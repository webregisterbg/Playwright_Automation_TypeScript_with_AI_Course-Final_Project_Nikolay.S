// The cart in the browser: business cases C1-C5 and D2 (free-shipping boundary).
// Carts are seeded through the API, so each test clicks only what it is testing.
import type { Cart } from '../../api/models';
import { expect, test } from '../../fixtures';
import { expectJson } from '../../helpers/api-assertions';
import { expectedSummary } from '../../test-data/business-rules';
import { shippingBoundaryCases } from '../../test-data/shipping-boundaries';
import { formatEuro, toCents } from '../../helpers/money';

test.describe('Cart', () => {
	test('C1 @smoke adding books from the catalog updates the badge; the same book again raises its quantity', async ({
		signedInCustomer,
		books,
		catalogPage,
		cartPage,
	}) => {
		const [first, second] = await books.createMany([{ price: 10 }, { price: 6.5 }]);
		if (!first || !second) throw new Error('Book setup failed');
		await catalogPage.goto();

		await catalogPage.addToCart(first.title);
		await expect(catalogPage.message).toHaveText(`"${first.title}" was added to your cart`);
		await expect(catalogPage.header.cartBadge).toHaveText('1');

		await catalogPage.addToCart(second.title);
		await expect(catalogPage.header.cartBadge).toHaveText('2');

		await catalogPage.addToCart(first.title);
		await expect(catalogPage.header.cartBadge).toHaveText('3');

		await cartPage.goto();
		await expect(cartPage.rows).toHaveCount(2);
		await expect(cartPage.quantityInput(first.title)).toHaveValue('2');
		await expect(cartPage.quantityInput(second.title)).toHaveValue('1');
		await expect(cartPage.lineTotal(first.title)).toHaveText('€20.00');
		await expect(cartPage.subtotal).toHaveText('€26.50');
		const cart = await expectJson<Cart>(await signedInCustomer.api.cart.getCart(), 200);
		expect(cart.itemCount).toBe(3);
	});

	test('C1 adding several copies from the details page', async ({ signedInCustomer, books, bookPage }) => {
		const book = await books.create();
		await bookPage.goto(book.id);

		await bookPage.addToCart(3);

		await expect(bookPage.message).toHaveText(`3 × "${book.title}" added to your cart`);
		await expect(bookPage.header.cartBadge).toHaveText('3');
		const cart = await expectJson<Cart>(await signedInCustomer.api.cart.getCart(), 200);
		expect(cart.items).toEqual([expect.objectContaining({ bookId: book.id, quantity: 3 })]);
	});

	test('C2 changing a quantity updates the line total, subtotal and total exactly', async ({
		signedInCustomer,
		books,
		shop,
		cartPage,
	}) => {
		const [first, second] = await books.createMany([{ price: 12.5 }, { price: 7.25 }]);
		if (!first || !second) throw new Error('Book setup failed');
		await shop.fillCart(signedInCustomer, [{ book: first }, { book: second }]);
		await cartPage.goto();
		await expect(cartPage.total).toHaveText('€24.74');

		await cartPage.setQuantity(first.title, 3);

		const expected = expectedSummary([
			{ priceCents: 1250, quantity: 3 },
			{ priceCents: 725, quantity: 1 },
		]);
		await expect(cartPage.message).toHaveText('Cart updated');
		await expect(cartPage.lineTotal(first.title)).toHaveText('€37.50');
		await expect(cartPage.subtotal).toHaveText(formatEuro(expected.subtotalCents));
		await expect(cartPage.shipping).toHaveText('€4.99');
		await expect(cartPage.total).toHaveText(formatEuro(expected.totalCents));
		await expect(cartPage.header.cartBadge).toHaveText('4');
	});

	test('C3 removing books updates the cart; removing the last one shows the empty cart', async ({
		signedInCustomer,
		books,
		shop,
		cartPage,
	}) => {
		const [first, second] = await books.createMany([{ price: 10 }, { price: 20 }]);
		if (!first || !second) throw new Error('Book setup failed');
		await shop.fillCart(signedInCustomer, [{ book: first }, { book: second, quantity: 2 }]);
		await cartPage.goto();
		await expect(cartPage.header.cartBadge).toHaveText('3');

		await cartPage.remove(second.title);

		await expect(cartPage.message).toHaveText(`"${second.title}" was removed from your cart`);
		await expect(cartPage.row(second.title)).toHaveCount(0);
		await expect(cartPage.subtotal).toHaveText('€10.00');
		await expect(cartPage.header.cartBadge).toHaveText('1');

		await cartPage.remove(first.title);

		await expect(cartPage.emptyCartMessage).toBeVisible();
		await expect(cartPage.rows).toHaveCount(0);
		await expect(cartPage.header.cartBadge).toHaveText('0');
	});

	test('C4 asking for more copies than in stock shows "Only N left" and keeps the old quantity', async ({
		signedInCustomer,
		books,
		shop,
		cartPage,
	}) => {
		const book = await books.create({ stock: 3 });
		await shop.fillCart(signedInCustomer, [{ book }]);
		await cartPage.goto();

		await cartPage.setQuantity(book.title, 5);

		await expect(cartPage.message).toHaveText(`Only 3 left in stock for "${book.title}"`);
		await expect(cartPage.quantityInput(book.title)).toHaveValue('1');
		expect((await shop.getCart(signedInCustomer)).items[0]?.quantity).toBe(1);
	});

	// The quantity field has max="10", so the BROWSER blocks the form before any request is sent
	// (the API rule itself, 400 "Quantity must be ...", is covered in tests/api/cart.spec.ts).
	test('C4 asking for more than 10 copies is blocked by the form', async ({ page, signedInCustomer, books, bookPage }) => {
		const book = await books.create({ stock: 50 });
		await bookPage.goto(book.id);
		const cartRequests: string[] = [];
		page.on('request', (request) => {
			if (request.method() === 'POST' && request.url().includes('/api/cart/items')) cartRequests.push(request.url());
		});

		await bookPage.addToCart(11);

		const validity = await bookPage.quantityValidity();
		expect(validity).toMatchObject({ valid: false, rangeOverflow: true });
		expect(validity.message).not.toBe('');
		await expect(bookPage.message).toBeHidden();
		await expect(bookPage.header.cartBadge).toHaveText('0');
		expect(cartRequests).toEqual([]);
		const cart = await expectJson<Cart>(await signedInCustomer.api.cart.getCart(), 200);
		expect(cart.items).toEqual([]);
	});

	test('C5 @smoke two customers in two browsers have separate carts', async ({
		createCustomer,
		books,
		openBrowserAs,
	}) => {
		const book = await books.create();
		const [alice, bob] = await Promise.all([createCustomer(), createCustomer()]);
		if (!alice || !bob) throw new Error('Customer setup failed');
		const aliceBrowser = await openBrowserAs(alice);
		const bobBrowser = await openBrowserAs(bob);

		await aliceBrowser.catalog.goto({ search: book.title });
		await aliceBrowser.catalog.addToCart(book.title);
		await expect(aliceBrowser.catalog.header.cartBadge).toHaveText('1');

		await bobBrowser.cart.goto();
		await expect(bobBrowser.cart.emptyCartMessage).toBeVisible();
		await expect(bobBrowser.cart.header.cartBadge).toHaveText('0');
		await expect(bobBrowser.cart.header.currentUser).toHaveText(`Hello, ${bob.user.name}`);

		await aliceBrowser.cart.goto();
		await expect(aliceBrowser.cart.row(book.title)).toBeVisible();
	});

	test.describe('D2 free-shipping boundary', () => {
		for (const { name, bookPrice, expected } of shippingBoundaryCases) {
			test(`D2 ${name} (${formatEuro(toCents(bookPrice))})`, async ({ signedInCustomer, books, shop, cartPage }) => {
				const book = await books.create({ price: bookPrice });
				await shop.fillCart(signedInCustomer, [{ book }]);

				await cartPage.goto();

				await expect(cartPage.subtotal).toHaveText(expected.subtotal);
				await expect(cartPage.shipping).toHaveText(expected.shipping);
				await expect(cartPage.total).toHaveText(expected.total);
				await expect(cartPage.shippingHint).toHaveText(expected.hint);
			});
		}
	});
});
