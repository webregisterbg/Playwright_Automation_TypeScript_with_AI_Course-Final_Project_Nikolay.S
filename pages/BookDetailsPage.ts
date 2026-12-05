import type { Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';

/** Book details at "/books/:id" (app/public/book.html). */
export class BookDetailsPage extends BasePage {
	readonly price: Locator;
	readonly stock: Locator;
	readonly quantityInput: Locator;
	readonly addToCartButton: Locator;
	readonly notFoundHeading: Locator;

	constructor(page: Page) {
		super(page);
		this.price = page.getByTestId('book-price');
		this.stock = page.getByTestId('stock');
		this.quantityInput = page.getByLabel('Quantity');
		this.addToCartButton = page.getByRole('button', { name: 'Add to cart', exact: true });
		this.notFoundHeading = page.getByRole('heading', { name: 'Book not found', exact: true });
	}

	async goto(bookId: number): Promise<void> {
		await this.page.goto(`/books/${bookId}`);
	}

	/** The browser's own (HTML) validation state of the quantity field. */
	async quantityValidity(): Promise<{ valid: boolean; rangeOverflow: boolean; message: string }> {
		return this.quantityInput.evaluate((input: HTMLInputElement) => ({
			valid: input.validity.valid,
			rangeOverflow: input.validity.rangeOverflow,
			message: input.validationMessage,
		}));
	}

	async addToCart(quantity = 1): Promise<void> {
		await this.quantityInput.fill(String(quantity));
		await this.addToCartButton.click();
	}
}
