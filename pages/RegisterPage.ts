import type { Locator, Page } from '@playwright/test';
import type { RegisterInput } from '../api/models';
import { BasePage } from './BasePage';

/** Registration at "/register" (app/public/register.html). Errors come from the API. */
export class RegisterPage extends BasePage {
	readonly nameInput: Locator;
	readonly emailInput: Locator;
	readonly passwordInput: Locator;
	readonly registerButton: Locator;

	constructor(page: Page) {
		super(page);
		this.nameInput = page.getByLabel('Full name');
		this.emailInput = page.getByLabel('Email');
		this.passwordInput = page.getByLabel('Password');
		this.registerButton = page.getByRole('button', { name: 'Register', exact: true });
	}

	async goto(): Promise<void> {
		await this.page.goto('/register');
	}

	async register(input: RegisterInput): Promise<void> {
		await this.nameInput.fill(input.name);
		await this.emailInput.fill(input.email);
		await this.passwordInput.fill(input.password);
		await this.registerButton.click();
	}
}
