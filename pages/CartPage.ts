import type { Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';

/** The cart at "/cart" (app/public/cart.html). Logged-in users only. */
export class CartPage extends BasePage {
	readonly rows: Locator;
	readonly subtotal: Locator;
	readonly shipping: Locator;
	readonly total: Locator;
	readonly shippingHint: Locator;
	readonly emptyCartMessage: Locator;
	readonly checkoutLink: Locator;

	constructor(page: Page) {
		super(page);
		this.rows = page.getByTestId('cart-row');
		this.subtotal = page.getByTestId('subtotal');
		this.shipping = page.getByTestId('shipping');
		this.total = page.getByTestId('total');
		this.shippingHint = page.getByTestId('shipping-hint');
		this.emptyCartMessage = page.getByTestId('empty-cart');
		this.checkoutLink = page.getByRole('link', { name: 'Proceed to checkout', exact: true });
	}

	async goto(): Promise<void> {
		await this.page.goto('/cart');
	}

	row(title: string): Locator {
		return this.rows.filter({ has: this.page.getByRole('cell', { name: title, exact: true }) });
	}

	quantityInput(title: string): Locator {
		return this.page.getByLabel(`Quantity for ${title}`, { exact: true });
	}

	lineTotal(title: string): Locator {
		return this.row(title).getByTestId('line-total');
	}

	/** Types a new quantity; the app saves it on the input's `change` event (fired on blur). */
	async setQuantity(title: string, quantity: number): Promise<void> {
		const input = this.quantityInput(title);
		await input.fill(String(quantity));
		await input.blur();
	}

	async remove(title: string): Promise<void> {
		await this.page.getByRole('button', { name: `Remove ${title}`, exact: true }).click();
	}

	async proceedToCheckout(): Promise<void> {
		await this.checkoutLink.click();
	}
}
