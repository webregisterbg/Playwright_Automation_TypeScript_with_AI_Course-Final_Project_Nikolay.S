import type { Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';

/** Form values as the admin types them. All optional, so invalid forms can be submitted. */
export interface AdminBookForm {
	title?: string;
	author?: string;
	genre?: string;
	price?: number;
	stock?: number;
	description?: string;
}

/** Book management at "/admin" (app/public/admin.html). Admins only. */
export class AdminPage extends BasePage {
	readonly accessDenied: Locator;
	readonly titleInput: Locator;
	readonly authorInput: Locator;
	readonly genreSelect: Locator;
	readonly priceInput: Locator;
	readonly stockInput: Locator;
	readonly descriptionInput: Locator;
	readonly addBookButton: Locator;
	readonly bookRows: Locator;

	constructor(page: Page) {
		super(page);
		this.accessDenied = page.getByTestId('access-denied');
		// Scoped to the "Add a book" form: the books table also has inputs labelled "Stock for <title>".
		const form = page.locator('#book-form');
		this.titleInput = form.getByLabel('Title');
		this.authorInput = form.getByLabel('Author');
		this.genreSelect = form.getByLabel('Genre');
		this.priceInput = form.getByLabel('Price');
		this.stockInput = form.getByLabel('Stock');
		this.descriptionInput = form.getByLabel('Description');
		this.addBookButton = page.getByRole('button', { name: 'Add book', exact: true });
		this.bookRows = page.getByTestId('admin-book-row');
	}

	async goto(): Promise<void> {
		await this.page.goto('/admin');
	}

	bookRow(title: string): Locator {
		return this.bookRows.filter({ has: this.page.getByRole('cell', { name: title, exact: true }) });
	}

	bookStockInput(title: string): Locator {
		return this.page.getByLabel(`Stock for ${title}`, { exact: true });
	}

	deleteButton(title: string): Locator {
		return this.page.getByRole('button', { name: `Delete ${title}`, exact: true });
	}

	/** Fills the "Add a book" form with the given values and submits it. */
	async addBook(form: AdminBookForm): Promise<void> {
		if (form.title !== undefined) await this.titleInput.fill(form.title);
		if (form.author !== undefined) await this.authorInput.fill(form.author);
		if (form.genre !== undefined) await this.genreSelect.selectOption({ label: form.genre });
		if (form.price !== undefined) await this.priceInput.fill(String(form.price));
		if (form.stock !== undefined) await this.stockInput.fill(String(form.stock));
		if (form.description !== undefined) await this.descriptionInput.fill(form.description);
		await this.addBookButton.click();
	}

	/** Changes a book's stock in the table; the app saves it on `change` (fired on blur). */
	async setStock(title: string, stock: number): Promise<void> {
		const input = this.bookStockInput(title);
		await input.fill(String(stock));
		await input.blur();
	}

	/** Clicks "Delete" and accepts or dismisses the native confirm() dialog on purpose. */
	async deleteBook(title: string, { confirm }: { confirm: boolean } = { confirm: true }): Promise<string> {
		const dialogMessage = new Promise<string>((resolve) => {
			this.page.once('dialog', async (dialog) => {
				resolve(dialog.message());
				if (confirm) await dialog.accept();
				else await dialog.dismiss();
			});
		});
		await this.deleteButton(title).click();
		return dialogMessage;
	}
}
