import type { APIResponse } from '@playwright/test';
import { BaseApi } from './BaseApi';
import type { BookQuery, NewBookInput, UpdateBookInput } from './models';

/** Catalog (public) and book management (admin only). */
export class BooksApi extends BaseApi {
	genres(): Promise<APIResponse> {
		return this.get('/api/genres');
	}

	list(query: BookQuery = {}): Promise<APIResponse> {
		const params = Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined)) as Record<string, string>;
		return this.get('/api/books', params);
	}

	getById(id: number | string): Promise<APIResponse> {
		return this.get(`/api/books/${id}`);
	}

	/** GET a path returned in a `Location` header, e.g. "/api/books/13". */
	getByLocation(location: string): Promise<APIResponse> {
		return this.get(location);
	}

	create(input: NewBookInput | Record<string, unknown>): Promise<APIResponse> {
		return this.post('/api/books', input);
	}

	update(id: number, changes: UpdateBookInput | Record<string, unknown>): Promise<APIResponse> {
		return this.patch(`/api/books/${id}`, changes);
	}

	remove(id: number): Promise<APIResponse> {
		return this.delete(`/api/books/${id}`);
	}
}
