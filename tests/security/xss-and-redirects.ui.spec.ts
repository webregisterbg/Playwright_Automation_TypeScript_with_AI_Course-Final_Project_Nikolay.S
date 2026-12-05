// Browser-side security: stored XSS through book titles and user names, and open redirects
// through the login page's ?returnTo= parameter (known defect SEC-1).
import type { Page } from '@playwright/test';
import { expect, test } from '../../fixtures';
import { uniqueId } from '../../test-data/factories';

/** A payload that marks <body> if it ever runs. Escaped output shows it as plain text. */
function xssPayload(): string {
	return `<img src=x onerror="document.body.dataset.xss='1'"> XSS ${uniqueId()}`;
}

/** Records (and dismisses) every dialog, so a payload that calls alert() is detected. */
function recordDialogs(page: Page): string[] {
	const messages: string[] = [];
	page.on('dialog', (dialog) => {
		messages.push(dialog.message());
		void dialog.dismiss();
	});
	return messages;
}

async function expectNoScriptRan(page: Page, dialogs: string[]): Promise<void> {
	await expect(page.locator('body')).not.toHaveAttribute('data-xss', '1');
	await expect(page.locator('img[src="x"]')).toHaveCount(0);
	expect(dialogs).toEqual([]);
}

test.describe('Stored XSS @security', () => {
	test('a script in a book title is shown as text in the catalog, book page and cart', async ({
		page,
		signedInCustomer,
		books,
		shop,
		catalogPage,
		bookPage,
		cartPage,
	}) => {
		const title = xssPayload();
		const book = await books.create({ title });
		await shop.fillCart(signedInCustomer, [{ book }]);
		const dialogs = recordDialogs(page);

		await catalogPage.goto({ search: book.title });
		await expect(catalogPage.bookTitles).toHaveText([title]);
		await expectNoScriptRan(page, dialogs);

		await bookPage.goto(book.id);
		await expect(bookPage.heading).toHaveText(title);
		await expectNoScriptRan(page, dialogs);

		await cartPage.goto();
		await expect(cartPage.row(title)).toBeVisible();
		await expect(cartPage.quantityInput(title)).toHaveValue('1');
		await expectNoScriptRan(page, dialogs);
	});

	test('a script in a book title is shown as text on the admin page', async ({
		page,
		signedInAdmin,
		books,
		adminPage,
	}) => {
		const title = xssPayload();
		await books.create({ title });
		const dialogs = recordDialogs(page);

		await adminPage.goto();
		await expect(adminPage.bookRow(title)).toBeVisible();
		await expect(adminPage.bookStockInput(title)).toHaveValue('20');
		await expectNoScriptRan(page, dialogs);
	});

	test('a script in a registration name is shown as text in the header', async ({
		createCustomer,
		openBrowserAs,
	}) => {
		const name = xssPayload();
		const customer = await createCustomer({ name });
		const browser = await openBrowserAs(customer);
		const dialogs = recordDialogs(browser.page);

		await browser.catalog.goto();
		await expect(browser.catalog.header.currentUser).toHaveText(`Hello, ${name}`);
		await expectNoScriptRan(browser.page, dialogs);
	});
});

test.describe('Open redirect after login @security', () => {
	test('an absolute returnTo URL is ignored: the user lands on the catalog', async ({
		page,
		customer,
		loginPage,
		catalogPage,
	}) => {
		// Safety net: if the app ever followed the link, the browser would get this local page
		// instead of contacting a real host.
		await page.route(/^https?:\/\/phishing\.invalid\//, (route) =>
			route.fulfill({ contentType: 'text/html', body: '<h1>Phishing page</h1>' }),
		);
		await loginPage.goto('https://phishing.invalid/login');
		const appOrigin = new URL(page.url()).origin;

		await loginPage.logIn(customer.credentials.email, customer.credentials.password);

		await expect(page).toHaveURL((url) => url.origin === appOrigin && url.pathname === '/');
		await expect(catalogPage.header.currentUser).toHaveText(`Hello, ${customer.user.name}`);
	});

	test(
		'SEC-1 a protocol-relative returnTo (//host) must not leave the shop',
		{
			annotation: {
				type: 'issue',
				description:
					'SEC-1: login.html redirects to any returnTo that starts with "/", so "//evil.invalid/x" sends the user to another site after login (open redirect). Fix: also reject values starting with "//" or "/\\", or resolve with new URL(returnTo, location.origin) and compare origins.',
			},
		},
		async ({ page, customer, loginPage }) => {
			// Known defect: EXPECTED to fail until SEC-1 is fixed.
			test.fail();

			// The "evil" host never leaves this machine: the request is answered locally.
			await page.route(/^https?:\/\/evil\.invalid\//, (route) =>
				route.fulfill({ contentType: 'text/html', body: '<h1>Evil page</h1>' }),
			);
			await loginPage.goto('//evil.invalid/steal');
			const appOrigin = new URL(page.url()).origin;

			await loginPage.logIn(customer.credentials.email, customer.credentials.password);
			// Wait for the redirect after login (the login page itself is on the shop's origin).
			await page.waitForURL((url) => !(url.origin === appOrigin && url.pathname === '/login'));

			expect(new URL(page.url()).origin, 'after login the user must stay on the shop').toBe(appOrigin);
			await expect(page.getByRole('heading', { name: 'Evil page' })).toHaveCount(0);
		},
	);
});
