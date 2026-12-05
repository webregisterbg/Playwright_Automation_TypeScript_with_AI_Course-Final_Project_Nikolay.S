// One object that groups every client for ONE identity (guest, a customer or the admin).
// Tests write `customer.api.cart.addItem(...)` instead of building clients themselves.
import type { APIRequestContext } from '@playwright/test';
import { AuthApi } from './AuthApi';
import { BooksApi } from './BooksApi';
import { CartApi } from './CartApi';
import { OrdersApi } from './OrdersApi';
import { SystemApi } from './SystemApi';

export class BookNestApi {
	readonly auth: AuthApi;
	readonly books: BooksApi;
	readonly cart: CartApi;
	readonly orders: OrdersApi;
	readonly system: SystemApi;

	constructor(request: APIRequestContext, token?: string) {
		this.auth = new AuthApi(request, token);
		this.books = new BooksApi(request, token);
		this.cart = new CartApi(request, token);
		this.orders = new OrdersApi(request, token);
		this.system = new SystemApi(request, token);
	}
}
