// Prepares cart and order state through the API, so a UI test clicks only what it tests
// (e.g. seed the cart through the API, then test checkout in the browser).
import type { Book, Cart, Order, ShippingAddress } from '../../api/models';
import { readJson } from '../../api/readJson';
import { buildShipping } from '../../test-data/factories';
import type { Session } from './sessions';
import type { TestDataRegistry } from './TestDataRegistry';

export interface CartLine {
	book: Book;
	quantity?: number;
}

export interface OrderOptions {
	promoCode?: string;
	shipping?: ShippingAddress;
}

export class ShopHelper {
	constructor(private readonly registry: TestDataRegistry) {}

	/** Puts the given books into the customer's cart and returns the resulting cart. */
	async fillCart(customer: Session, lines: CartLine[]): Promise<Cart> {
		let cart = await readJson<Cart>(await customer.api.cart.getCart(), 200);
		for (const { book, quantity = 1 } of lines) {
			cart = await readJson<Cart>(await customer.api.cart.addItem({ bookId: book.id, quantity }), 201);
		}
		return cart;
	}

	/** Fills the cart and places an order through the API. The order is cancelled after the test. */
	async placeOrder(customer: Session, lines: CartLine[], options: OrderOptions = {}): Promise<Order> {
		await this.fillCart(customer, lines);
		const order = await readJson<Order>(
			await customer.api.orders.place({
				shipping: options.shipping ?? buildShipping(),
				...(options.promoCode === undefined ? {} : { promoCode: options.promoCode }),
			}),
			201,
		);
		this.trackOrder(customer, order.id);
		return order;
	}

	/** Registers an order created another way (e.g. through the checkout UI) for cleanup. */
	trackOrder(customer: Session, orderId: number): void {
		this.registry.trackOrder(orderId, customer.api.orders);
	}

	async getCart(customer: Session, promo?: string): Promise<Cart> {
		return readJson<Cart>(await customer.api.cart.getCart(promo), 200);
	}

	async getOrder(customer: Session, orderId: number): Promise<Order> {
		return readJson<Order>(await customer.api.orders.getById(orderId), 200);
	}
}
