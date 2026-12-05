// Book management in the browser: business cases F1-F5.
// The admin page is used only by the admin; customers act in their own second browser.
import { expect, test } from '../../fixtures';
import { invalidBookCases } from '../../test-data/book-validation-cases';
import { buildBook, buildShipping } from '../../test-data/factories';

test.describe('Admin', () => {
	test('F1 @smoke the admin adds a book; a customer finds it and buys it', async ({
		signedInAdmin: _,
		customer,
		books,
		shop,
		adminPage,
		openBrowserAs,
	}) => {
		const book = buildBook({ genre: 'Technology', price: 23.4, stock: 5 });
		await adminPage.goto();

		await adminPage.addBook(book);

		await expect(adminPage.message).toHaveText(`Book "${book.title}" was added`);
		const created = await books.findByTitle(book.title);
		if (!created) throw new Error(`Book "${book.title}" was not created`);
		books.track(created.id);
		await expect(adminPage.bookRow(book.title)).toContainText('€23.40');
		await expect(adminPage.bookStockInput(book.title)).toHaveValue('5');

		const shopper = await openBrowserAs(customer);
		await shopper.catalog.goto();
		await shopper.catalog.search(book.title);
		await expect(shopper.catalog.bookTitles).toHaveText([book.title]);
		await shopper.catalog.addToCart(book.title);
		await expect(shopper.catalog.header.cartBadge).toHaveText('1');
		await shopper.checkout.goto();
		await shopper.checkout.placeOrder(buildShipping());

		await expect(shopper.page).toHaveURL(/\/orders\/\d+\?placed=1$/);
		shop.trackOrder(customer, shopper.order.orderIdFromUrl());
		await expect(shopper.order.item(book.title)).toBeVisible();
		await expect(shopper.order.total).toHaveText('€28.39');
		expect((await books.get(created.id)).stock).toBe(4);
	});

	for (const { name, overrides, expectedError } of invalidBookCases) {
		test(`F2 adding a book with ${name} shows "${expectedError}"`, async ({ signedInAdmin: _, books, adminPage }) => {
			const book = buildBook(overrides);
			await adminPage.goto();

			await adminPage.addBook(book);

			await expect(adminPage.message).toHaveText(expectedError);
			// Nothing was created (and if the check ever fails, the book is still cleaned up).
			const created = await books.findByTitle(book.title);
			if (created) books.track(created.id);
			expect(created).toBeUndefined();
		});
	}

	test('F2 @edge a book without a genre is rejected with the list of genres', async ({
		signedInAdmin: _,
		adminPage,
	}) => {
		const { genre: _genre, ...withoutGenre } = buildBook();
		await adminPage.goto();

		await adminPage.addBook(withoutGenre);

		await expect(adminPage.message).toHaveText(/^Genre must be one of: Fiction, Fantasy/);
	});

	test('F3 setting the stock to 0 makes the catalog show "Out of stock"', async ({
		signedInAdmin: _,
		customer,
		books,
		adminPage,
		openBrowserAs,
	}) => {
		const book = await books.create({ stock: 4 });
		await adminPage.goto();

		await adminPage.setStock(book.title, 0);

		await expect(adminPage.message).toHaveText(`Stock for "${book.title}" is now 0`);
		const shopper = await openBrowserAs(customer);
		await shopper.catalog.goto({ search: book.title });
		await expect(shopper.catalog.outOfStockBadge(book.title)).toBeVisible();
		await expect(shopper.catalog.cardAddButton(book.title)).toBeDisabled();
	});

	test('F4 deleting a book (confirmed) removes it from the admin list, the catalog and the API', async ({
		signedInAdmin: _,
		guestApi,
		books,
		adminPage,
		catalogPage,
	}) => {
		const book = await books.create();
		await adminPage.goto();

		const question = await adminPage.deleteBook(book.title, { confirm: true });

		expect(question).toBe(`Delete "${book.title}"?`);
		await expect(adminPage.message).toHaveText(`Book "${book.title}" was deleted`);
		await expect(adminPage.bookRow(book.title)).toHaveCount(0);
		expect((await guestApi.books.getById(book.id)).status()).toBe(404);

		await catalogPage.goto({ search: book.title });
		await expect(catalogPage.resultsCount).toHaveText('0 books found');
	});

	test('F4 @edge dismissing the delete confirmation keeps the book', async ({ signedInAdmin: _, books, adminPage }) => {
		const book = await books.create();
		await adminPage.goto();

		await adminPage.deleteBook(book.title, { confirm: false });

		await expect(adminPage.bookRow(book.title)).toBeVisible();
		await expect(adminPage.message).toBeHidden();
		expect((await books.get(book.id)).id).toBe(book.id);
	});

	test('F5 @smoke a customer sees "Access denied" on /admin and no Admin link', async ({
		signedInCustomer: _,
		adminPage,
	}) => {
		await adminPage.goto();

		await expect(adminPage.accessDenied).toHaveText('Access denied. Only administrators can manage books.');
		await expect(adminPage.addBookButton).toHaveCount(0);
		await expect(adminPage.header.adminLink).toHaveCount(0);
	});

	test('F5 a guest opening /admin is sent to log in', async ({ page, adminPage }) => {
		await adminPage.goto();
		await expect(page).toHaveURL('/login?returnTo=%2Fadmin');
	});

	test('F5 the admin sees the Admin link in the header', async ({ signedInAdmin: _, catalogPage }) => {
		await catalogPage.goto();
		await expect(catalogPage.header.adminLink).toBeVisible();
		await catalogPage.header.adminLink.click();
		await expect(catalogPage.heading).toHaveText('Manage books');
	});
});
