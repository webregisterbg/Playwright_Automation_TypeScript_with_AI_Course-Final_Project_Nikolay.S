// Order history in the browser: business cases E1-E4. Orders are placed through the API.
import { expect, test } from '../../fixtures';
import { formatEuro, toCents } from '../../helpers/money';

test.describe('Orders', () => {
	test('E1 @smoke "My orders" lists my orders newest first, with status and total', async ({
		signedInCustomer,
		books,
		shop,
		ordersPage,
	}) => {
		const book = await books.create({ price: 20 });
		const older = await shop.placeOrder(signedInCustomer, [{ book }]);
		const newer = await shop.placeOrder(signedInCustomer, [{ book, quantity: 3 }]);

		await ordersPage.goto();

		await expect(ordersPage.orderLinks).toHaveText([`#${newer.id}`, `#${older.id}`]);
		await expect(ordersPage.status(newer.id)).toHaveText('placed');
		await expect(ordersPage.row(newer.id)).toContainText(formatEuro(toCents(newer.total)));
		await expect(ordersPage.row(older.id)).toContainText('€24.99');
	});

	test('E1 @edge a customer without orders sees an empty history', async ({ signedInCustomer: _, ordersPage }) => {
		await ordersPage.goto();
		await expect(ordersPage.noOrdersMessage).toHaveText('You have not placed any orders yet.');
		await expect(ordersPage.rows).toHaveCount(0);
	});

	test('E2 @smoke cancelling an order (confirmed) sets it to cancelled and restores the stock', async ({
		signedInCustomer,
		books,
		shop,
		ordersPage,
		orderPage,
	}) => {
		const book = await books.create({ stock: 10 });
		const order = await shop.placeOrder(signedInCustomer, [{ book, quantity: 4 }]);
		await ordersPage.goto();
		await ordersPage.openOrder(order.id);

		const question = await orderPage.cancelOrder({ confirm: true });

		expect(question).toBe(`Cancel order #${order.id}?`);
		await expect(orderPage.message).toHaveText(`Order #${order.id} was cancelled`);
		await expect(orderPage.status).toHaveText('cancelled');
		expect((await books.get(book.id)).stock).toBe(10);

		await ordersPage.goto();
		await expect(ordersPage.status(order.id)).toHaveText('cancelled');
	});

	test('E2 @edge dismissing the confirmation keeps the order placed', async ({
		signedInCustomer,
		books,
		shop,
		orderPage,
	}) => {
		const book = await books.create({ stock: 10 });
		const order = await shop.placeOrder(signedInCustomer, [{ book, quantity: 2 }]);
		await orderPage.goto(order.id);

		await orderPage.cancelOrder({ confirm: false });

		await expect(orderPage.status).toHaveText('placed');
		await expect(orderPage.cancelButton).toBeVisible();
		await expect(orderPage.message).toBeHidden();
		expect((await shop.getOrder(signedInCustomer, order.id)).status).toBe('placed');
		expect((await books.get(book.id)).stock).toBe(8);
	});

	test('E3 a cancelled order shows no "Cancel order" button', async ({ signedInCustomer, books, shop, orderPage }) => {
		const book = await books.create();
		const order = await shop.placeOrder(signedInCustomer, [{ book }]);
		await signedInCustomer.api.orders.cancel(order.id);

		await orderPage.goto(order.id);

		await expect(orderPage.status).toHaveText('cancelled');
		await expect(orderPage.cancelButton).toHaveCount(0);
	});

	test('E4 @smoke another customer opening my order sees "Order not found"', async ({
		customer,
		createCustomer,
		books,
		shop,
		openBrowserAs,
	}) => {
		const book = await books.create();
		const order = await shop.placeOrder(customer, [{ book }]);
		const intruder = await openBrowserAs(await createCustomer());

		await intruder.order.goto(order.id);

		await expect(intruder.order.notFoundHeading).toBeVisible();
		await expect(intruder.page.getByText(`Order ${order.id} not found`)).toBeVisible();
		await expect(intruder.order.shippingAddress).toHaveCount(0);
		await expect(intruder.order.cancelButton).toHaveCount(0);
	});
});
