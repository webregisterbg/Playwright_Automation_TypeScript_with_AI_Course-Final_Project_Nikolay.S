import type { Locator, Page } from '@playwright/test';

/** The header rendered on every BookNest page by app.js (renderHeader). */
export class Header {
	readonly cartBadge: Locator;
	readonly currentUser: Locator;
	readonly logOutButton: Locator;
	readonly logInLink: Locator;
	readonly myOrdersLink: Locator;
	readonly adminLink: Locator;
	readonly cartLink: Locator;

	constructor(private readonly page: Page) {
		this.cartBadge = page.getByTestId('cart-count');
		this.currentUser = page.getByTestId('current-user');
		this.logOutButton = page.getByRole('button', { name: 'Log out', exact: true });
		this.logInLink = page.getByRole('link', { name: 'Log in', exact: true });
		const nav = page.getByRole('navigation', { name: 'Main' });
		this.myOrdersLink = nav.getByRole('link', { name: 'My orders', exact: true });
		this.adminLink = nav.getByRole('link', { name: 'Admin', exact: true });
		this.cartLink = nav.getByRole('link', { name: 'Cart', exact: true });
	}

	/** Logs out and waits for the login page the app redirects to. */
	async logOut(): Promise<void> {
		await this.logOutButton.click();
		await this.page.waitForURL(/\/login\?loggedOut=1$/);
	}
}
