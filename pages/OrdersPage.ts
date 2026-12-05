import type { Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';

/** "My orders" at "/orders" (app/public/orders.html). */
export class OrdersPage extends BasePage {
	readonly rows: Locator;
	/** The "#1001" links of all rows, in display order (newest first). */
	readonly orderLinks: Locator;
	readonly noOrdersMessage: Locator;

	constructor(page: Page) {
		super(page);
		this.rows = page.getByTestId('order-row');
		this.orderLinks = this.rows.getByRole('link');
		this.noOrdersMessage = page.getByTestId('no-orders');
	}

	async goto(): Promise<void> {
		await this.page.goto('/orders');
	}

	row(orderId: number): Locator {
		return this.rows.filter({ has: this.page.getByRole('link', { name: `#${orderId}`, exact: true }) });
	}

	status(orderId: number): Locator {
		return this.row(orderId).getByTestId('order-status');
	}

	async openOrder(orderId: number): Promise<void> {
		await this.page.getByRole('link', { name: `#${orderId}`, exact: true }).click();
	}
}
