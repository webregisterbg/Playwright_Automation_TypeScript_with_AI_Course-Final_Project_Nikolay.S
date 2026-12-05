// Checkout in the browser: business cases D1, D3-D6.
import { expect, test } from '../../fixtures';
import { expectedSummary } from '../../test-data/business-rules';
import { invalidShippingUiCases } from '../../test-data/checkout-validation-cases';
import { buildShipping } from '../../test-data/factories';
import { formatEuro } from '../../helpers/money';

test.describe('Checkout', () => {
	test('D1 @smoke end-to-end: catalog -> cart -> checkout -> confirmation with items, total and address', async ({
		page,
		signedInCustomer,
		books,
		shop,
		catalogPage,
		cartPage,
		checkoutPage,
		orderPage,
	}) => {
		const [first, second] = await books.createMany([{ price: 12.5 }, { price: 7.25 }]);
		if (!first || !second) throw new Error('Book setup failed');
		const shipping = buildShipping();
		const expected = expectedSummary([
			{ priceCents: 1250, quantity: 2 },
			{ priceCents: 725, quantity: 1 },
		]);

		await catalogPage.goto();
		await catalogPage.addToCart(first.title);
		await expect(catalogPage.header.cartBadge).toHaveText('1');
		await catalogPage.addToCart(first.title);
		await expect(catalogPage.header.cartBadge).toHaveText('2');
		await catalogPage.addToCart(second.title);
		await expect(catalogPage.header.cartBadge).toHaveText('3');

		await catalogPage.header.cartLink.click();
		await expect(cartPage.total).toHaveText(formatEuro(expected.totalCents));
		await cartPage.proceedToCheckout();

		await expect(checkoutPage.itemCount).toHaveText('3');
		await expect(checkoutPage.total).toHaveText(formatEuro(expected.totalCents));
		await checkoutPage.placeOrder(shipping);

		await expect(page).toHaveURL(/\/orders\/\d+\?placed=1$/);
		const orderId = orderPage.orderIdFromUrl();
		shop.trackOrder(signedInCustomer, orderId);

		await expect(orderPage.message).toHaveText('Thank you! Your order has been placed.');
		await expect(orderPage.heading).toHaveText(`Order #${orderId}`);
		await expect(orderPage.status).toHaveText('placed');
		await expect(orderPage.items).toHaveCount(2);
		await expect(orderPage.item(first.title)).toContainText('€25.00');
		await expect(orderPage.item(second.title)).toContainText('€7.25');
		await expect(orderPage.subtotal).toHaveText(formatEuro(expected.subtotalCents));
		await expect(orderPage.shipping).toHaveText(formatEuro(expected.shippingCents));
		await expect(orderPage.total).toHaveText(formatEuro(expected.totalCents));
		await expect(orderPage.shippingAddress).toContainText(shipping.fullName);
		await expect(orderPage.shippingAddress).toContainText(shipping.address);
		await expect(orderPage.shippingAddress).toContainText(`${shipping.postcode} ${shipping.city}`);
	});

	test('D3 a valid promo code in lower case is applied; an unknown code is rejected', async ({
		signedInCustomer,
		books,
		shop,
		checkoutPage,
	}) => {
		const book = await books.create({ price: 30 });
		await shop.fillCart(signedInCustomer, [{ book }]);
		await checkoutPage.goto();
		await expect(checkoutPage.total).toHaveText('€34.99');

		await checkoutPage.applyPromo('bookworm20');

		await expect(checkoutPage.message).toHaveText('Promo code BOOKWORM20 applied: 20% off');
		await expect(checkoutPage.discount).toHaveText('-€6.00');
		await expect(checkoutPage.total).toHaveText('€28.99');

		await checkoutPage.applyPromo('NOT-A-CODE');

		await expect(checkoutPage.message).toHaveText('Promo code is not valid');
		await expect(checkoutPage.discount).toHaveCount(0);
		await expect(checkoutPage.total).toHaveText('€34.99');
	});

	test('D4 BOOKWORM20 on a €50.00 cart turns free shipping into €4.99 (total €44.99)', async ({
		page,
		signedInCustomer,
		books,
		shop,
		checkoutPage,
		orderPage,
	}) => {
		const book = await books.create({ price: 50 });
		await shop.fillCart(signedInCustomer, [{ book }]);
		await checkoutPage.goto();
		await expect(checkoutPage.shipping).toHaveText('FREE');
		await expect(checkoutPage.total).toHaveText('€50.00');

		await checkoutPage.applyPromo('BOOKWORM20');

		await expect(checkoutPage.discount).toHaveText('-€10.00');
		await expect(checkoutPage.shipping).toHaveText('€4.99');
		await expect(checkoutPage.total).toHaveText('€44.99');

		// The order is charged exactly what the summary showed.
		await checkoutPage.placeOrder(buildShipping());
		await expect(page).toHaveURL(/\/orders\/\d+\?placed=1$/);
		shop.trackOrder(signedInCustomer, orderPage.orderIdFromUrl());
		await expect(orderPage.discount).toHaveText('-€10.00');
		await expect(orderPage.shipping).toHaveText('€4.99');
		await expect(orderPage.total).toHaveText('€44.99');
	});

	for (const { name, overrides, expectedError } of invalidShippingUiCases) {
		test(`D5 ${name} is rejected with "${expectedError}" and the cart is kept`, async ({
			page,
			signedInCustomer,
			books,
			shop,
			checkoutPage,
		}) => {
			const book = await books.create();
			await shop.fillCart(signedInCustomer, [{ book }]);
			await checkoutPage.goto();
			await expect(checkoutPage.itemCount).toHaveText('1');

			await checkoutPage.placeOrder(buildShipping(overrides));

			await expect(checkoutPage.message).toHaveText(expectedError);
			await expect(page).toHaveURL(/\/checkout$/);
			expect((await shop.getCart(signedInCustomer)).items).toHaveLength(1);
		});
	}

	test('D6 after ordering the cart is empty and the stock went down', async ({
		page,
		signedInCustomer,
		books,
		shop,
		checkoutPage,
		cartPage,
		orderPage,
		bookPage,
	}) => {
		const book = await books.create({ stock: 10 });
		await shop.fillCart(signedInCustomer, [{ book, quantity: 3 }]);
		await checkoutPage.goto();

		await checkoutPage.placeOrder(buildShipping());
		await expect(page).toHaveURL(/\/orders\/\d+\?placed=1$/);
		shop.trackOrder(signedInCustomer, orderPage.orderIdFromUrl());

		await expect(orderPage.header.cartBadge).toHaveText('0');
		await cartPage.goto();
		await expect(cartPage.emptyCartMessage).toBeVisible();
		await bookPage.goto(book.id);
		await expect(bookPage.stock).toHaveText('7 in stock');
	});

	// `signedInCustomer` is requested only to be logged in (a guest would be sent to /login).
	test('D6 @edge checkout with an empty cart says the cart is empty', async ({ signedInCustomer: _, checkoutPage }) => {
		await checkoutPage.goto();
		await expect(checkoutPage.emptyCartMessage).toBeVisible();
		await expect(checkoutPage.placeOrderButton).toHaveCount(0);
	});
});
