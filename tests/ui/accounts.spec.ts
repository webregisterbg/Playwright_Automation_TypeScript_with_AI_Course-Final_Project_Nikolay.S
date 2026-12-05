// Accounts in the browser: business cases A1-A6.
import { expect, test } from '../../fixtures';
import { SESSION_STORAGE_KEYS } from '../../fixtures/support/sessions';
import { AUTH_ERRORS } from '../../test-data/access-control-cases';
import { buildCustomer } from '../../test-data/factories';
import { invalidRegistrationCases } from '../../test-data/registration-cases';

test.describe('Accounts', () => {
	test('A1 @smoke a visitor registers, logs in and is greeted by name', async ({ page, registerPage, loginPage }) => {
		const input = buildCustomer();

		await registerPage.goto();
		await registerPage.register(input);

		await expect(page).toHaveURL(/\/login\?registered=1$/);
		await expect(loginPage.message).toHaveText('Account created. You can log in now.');

		await loginPage.logIn(input.email, input.password);

		await expect(page).toHaveURL((url) => url.pathname === '/');
		await expect(loginPage.header.currentUser).toHaveText(`Hello, ${input.name}`);
		await expect(loginPage.header.myOrdersLink).toBeVisible();
		await expect(loginPage.header.adminLink).toBeHidden();
		await expect(loginPage.header.logInLink).toBeHidden();
	});

	for (const { name, input, expectedError } of invalidRegistrationCases) {
		test(`A2 registration with ${name} shows "${expectedError}"`, async ({ page, registerPage }) => {
			await registerPage.goto();
			await registerPage.register(buildCustomer(input));

			await expect(registerPage.message).toHaveText(expectedError);
			await expect(page).toHaveURL(/\/register$/);
		});
	}

	test('A3 registering an email that already exists (in another letter case) is rejected', async ({
		page,
		customer,
		registerPage,
	}) => {
		await registerPage.goto();
		await registerPage.register(buildCustomer({ email: customer.user.email.toUpperCase() }));

		await expect(registerPage.message).toHaveText('Email is already registered');
		await expect(page).toHaveURL(/\/register$/);
	});

	test('A4 a wrong password shows an error and the visitor stays logged out', async ({ page, customer, loginPage }) => {
		await loginPage.goto();
		await loginPage.logIn(customer.user.email, 'Wrong-password-1');

		await expect(loginPage.message).toHaveText('Invalid email or password');
		await expect(page).toHaveURL(/\/login$/);
		await expect(loginPage.header.logInLink).toBeVisible();
		await expect(loginPage.header.currentUser).toBeHidden();
		expect(await page.evaluate((key) => localStorage.getItem(key), SESSION_STORAGE_KEYS.token)).toBeNull();
	});

	test('A5 @smoke after logging out, private pages send the user to log in and the token is dead', async ({
		page,
		signedInCustomer,
		catalogPage,
		loginPage,
	}) => {
		await catalogPage.goto();
		await expect(catalogPage.header.currentUser).toHaveText(`Hello, ${signedInCustomer.user.name}`);

		await catalogPage.header.logOut();
		await expect(loginPage.message).toHaveText('You have been logged out');
		await expect(loginPage.header.logInLink).toBeVisible();

		for (const path of ['/cart', '/orders', '/checkout']) {
			await page.goto(path);
			await expect(page).toHaveURL(`/login?returnTo=${encodeURIComponent(path)}`);
		}

		// The server forgot the session too: the old token is rejected by the API.
		const me = await signedInCustomer.api.auth.me();
		expect(me.status()).toBe(401);
		expect(await me.json()).toEqual({ error: AUTH_ERRORS.unauthenticated });
	});

	test('A6 a guest opening checkout logs in and comes back to checkout', async ({
		page,
		customer,
		books,
		shop,
		loginPage,
		checkoutPage,
	}) => {
		const book = await books.create();
		await shop.fillCart(customer, [{ book }]);

		await checkoutPage.goto();
		await expect(page).toHaveURL('/login?returnTo=%2Fcheckout');

		await loginPage.logIn(customer.credentials.email, customer.credentials.password);

		await expect(page).toHaveURL((url) => url.pathname === '/checkout');
		await expect(checkoutPage.heading).toHaveText('Checkout');
		await expect(checkoutPage.itemCount).toHaveText('1');
	});

	test('A6 @edge a guest adding to cart from the catalog is sent to log in and back to the catalog', async ({
		page,
		books,
		catalogPage,
	}) => {
		const book = await books.create();
		await catalogPage.goto({ search: book.title });

		await catalogPage.addToCart(book.title);

		await expect(page).toHaveURL((url) => url.pathname === '/login' && (url.searchParams.get('returnTo') ?? '').startsWith('/?'));
	});
});
