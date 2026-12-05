import type { Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';

/** Order details / confirmation at "/orders/:id" (app/public/order.html). */
export class OrderDetailsPage extends BasePage {
	readonly status: Locator;
	readonly items: Locator;
	readonly subtotal: Locator;
	readonly discount: Locator;
	readonly shipping: Locator;
	readonly total: Locator;
	readonly shippingAddress: Locator;
	readonly cancelButton: Locator;
	readonly notFoundHeading: Locator;

	constructor(page: Page) {
		super(page);
		this.status = page.getByTestId('order-status');
		this.items = page.getByTestId('order-item');
		this.subtotal = page.getByTestId('subtotal');
		this.discount = page.getByTestId('discount');
		this.shipping = page.getByTestId('shipping');
		this.total = page.getByTestId('total');
		this.shippingAddress = page.getByTestId('shipping-address');
		this.cancelButton = page.getByRole('button', { name: 'Cancel order', exact: true });
		this.notFoundHeading = page.getByRole('heading', { name: 'Order not found', exact: true });
	}

	async goto(orderId: number): Promise<void> {
		await this.page.goto(`/orders/${orderId}`);
	}

	/** One line of the order, found by the book title. */
	item(title: string): Locator {
		return this.items.filter({ has: this.page.getByRole('cell', { name: title, exact: true }) });
	}

	/** The order id from the current URL ("/orders/1007?placed=1" -> 1007). */
	orderIdFromUrl(): number {
		const match = /\/orders\/(\d+)/.exec(new URL(this.page.url()).pathname);
		if (!match?.[1]) throw new Error(`Not on an order page: ${this.page.url()}`);
		return Number(match[1]);
	}

	/**
	 * Clicks "Cancel order" and answers the native confirm() dialog on purpose.
	 * Returns the dialog text so the test can check what the user was asked.
	 */
	async cancelOrder({ confirm }: { confirm: boolean } = { confirm: true }): Promise<string> {
		const dialogMessage = new Promise<string>((resolve) => {
			this.page.once('dialog', async (dialog) => {
				resolve(dialog.message());
				if (confirm) await dialog.accept();
				else await dialog.dismiss();
			});
		});
		await this.cancelButton.click();
		return dialogMessage;
	}
}
