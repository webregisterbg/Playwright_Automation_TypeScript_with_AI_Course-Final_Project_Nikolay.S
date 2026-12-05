import type { Locator, Page } from '@playwright/test';
import { Header } from './components/Header';

/** What every BookNest page has: the shared header and the status message line. */
export abstract class BasePage {
	readonly header: Header;
	/** `<p id="message" role="status">`: success and error messages (showMessage in app.js). */
	readonly message: Locator;
	readonly heading: Locator;

	constructor(protected readonly page: Page) {
		this.header = new Header(page);
		this.message = page.locator('#message');
		this.heading = page.getByRole('heading', { level: 1 });
	}
}
