import type { APIResponse } from '@playwright/test';
import { BaseApi } from './BaseApi';
import type { AddCartItemInput } from './models';

/** One cart per logged-in user. */
export class CartApi extends BaseApi {
	/** GET /api/cart, optionally priced with a promo code. */
	getCart(promo?: string): Promise<APIResponse> {
		return this.get('/api/cart', promo === undefined ? undefined : { promo });
	}

	/** Accepts typed input, or any object for negative tests (e.g. quantity "2"). */
	addItem(input: AddCartItemInput | Record<string, unknown>): Promise<APIResponse> {
		return this.post('/api/cart/items', input);
	}

	updateQuantity(bookId: number, quantity: unknown): Promise<APIResponse> {
		return this.patch(`/api/cart/items/${bookId}`, { quantity });
	}

	removeItem(bookId: number): Promise<APIResponse> {
		return this.delete(`/api/cart/items/${bookId}`);
	}
}
