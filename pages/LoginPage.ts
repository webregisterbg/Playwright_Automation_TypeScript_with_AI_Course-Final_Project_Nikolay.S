import type { Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';

/** Login at "/login", with optional "?returnTo=" (app/public/login.html). */
export class LoginPage extends BasePage {
	readonly emailInput: Locator;
	readonly passwordInput: Locator;
	readonly logInButton: Locator;

	constructor(page: Page) {
		super(page);
		this.emailInput = page.getByLabel('Email');
		this.passwordInput = page.getByLabel('Password');
		this.logInButton = page.getByRole('button', { name: 'Log in', exact: true });
	}

	/** Opens the login page directly, optionally with a raw returnTo value. */
	async goto(returnTo?: string): Promise<void> {
		await this.page.goto(returnTo === undefined ? '/login' : `/login?returnTo=${encodeURIComponent(returnTo)}`);
	}

	async logIn(email: string, password: string): Promise<void> {
		await this.emailInput.fill(email);
		await this.passwordInput.fill(password);
		await this.logInButton.click();
	}
}
