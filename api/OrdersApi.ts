import type { APIResponse } from '@playwright/test';
import { BaseApi } from './BaseApi';
import type { PlaceOrderInput } from './models';

/** Orders of the logged-in user (an admin can read every order). */
export class OrdersApi extends BaseApi {
	/** Places an order from the current cart. Any object is accepted for negative tests. */
	place(input: PlaceOrderInput | Record<string, unknown>): Promise<APIResponse> {
		return this.post('/api/orders', input);
	}

	list(): Promise<APIResponse> {
		return this.get('/api/orders');
	}

	getById(id: number): Promise<APIResponse> {
		return this.get(`/api/orders/${id}`);
	}

	/** GET a path returned in a `Location` header, e.g. "/api/orders/1001". */
	getByLocation(location: string): Promise<APIResponse> {
		return this.get(location);
	}

	cancel(id: number): Promise<APIResponse> {
		return this.post(`/api/orders/${id}/cancel`);
	}
}
