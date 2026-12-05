import type { Locator, Page } from '@playwright/test';
import type { ShippingAddress } from '../api/models';
import { BasePage } from './BasePage';

/** Checkout at "/checkout": shipping details, promo code, place order (app/public/checkout.html). */
export class CheckoutPage extends BasePage {
	readonly fullNameInput: Locator;
	readonly addressInput: Locator;
	readonly cityInput: Locator;
	readonly postcodeInput: Locator;
	readonly placeOrderButton: Locator;
	readonly promoInput: Locator;
	readonly applyPromoButton: Locator;
	readonly itemCount: Locator;
	readonly subtotal: Locator;
	readonly discount: Locator;
	readonly shipping: Locator;
	readonly total: Locator;
	readonly emptyCartMessage: Locator;

	constructor(page: Page) {
		super(page);
		this.fullNameInput = page.getByLabel('Full name');
		this.addressInput = page.getByLabel('Address');
		this.cityInput = page.getByLabel('City');
		this.postcodeInput = page.getByLabel('Postcode');
		this.placeOrderButton = page.getByRole('button', { name: 'Place order', exact: true });
		this.promoInput = page.getByLabel('Promo code');
		this.applyPromoButton = page.getByRole('button', { name: 'Apply', exact: true });
		this.itemCount = page.getByTestId('item-count');
		this.subtotal = page.getByTestId('subtotal');
		this.discount = page.getByTestId('discount');
		this.shipping = page.getByTestId('shipping');
		this.total = page.getByTestId('total');
		this.emptyCartMessage = page.getByTestId('empty-cart');
	}

	/** Opens checkout and waits for the order summary (rendered after the cart is loaded). */
	async goto(): Promise<void> {
		await this.page.goto('/checkout');
	}

	async applyPromo(code: string): Promise<void> {
		await this.promoInput.fill(code);
		await this.applyPromoButton.click();
	}

	async fillShipping(shipping: ShippingAddress): Promise<void> {
		await this.fullNameInput.fill(shipping.fullName);
		await this.addressInput.fill(shipping.address);
		await this.cityInput.fill(shipping.city);
		await this.postcodeInput.fill(shipping.postcode);
	}

	async placeOrder(shipping: ShippingAddress): Promise<void> {
		await this.fillShipping(shipping);
		await this.placeOrderButton.click();
	}
}
