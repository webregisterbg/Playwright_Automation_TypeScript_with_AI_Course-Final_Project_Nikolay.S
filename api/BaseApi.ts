// Base class of every API client. It owns the HTTP context and the optional session token,
// so the clients only describe endpoints. The same client class serves positive tests
// (with a valid token) and negative tests (no token, a forged token, a logged-out token).
import type { APIRequestContext, APIResponse } from '@playwright/test';

type QueryParams = Record<string, string | number | boolean>;

export abstract class BaseApi {
	constructor(
		protected readonly request: APIRequestContext,
		/** Bearer token. `undefined` sends no Authorization header at all. */
		protected readonly token?: string,
	) {}

	/** Headers for this client. `extra` can override them, e.g. to send a malformed header. */
	protected headers(extra: Record<string, string> = {}): Record<string, string> {
		return {
			...(this.token === undefined ? {} : { Authorization: `Bearer ${this.token}` }),
			...extra,
		};
	}

	protected get(path: string, params?: QueryParams): Promise<APIResponse> {
		return this.request.get(path, { headers: this.headers(), params });
	}

	protected post(path: string, data?: unknown): Promise<APIResponse> {
		return this.request.post(path, { headers: this.headers(), data });
	}

	protected patch(path: string, data: unknown): Promise<APIResponse> {
		return this.request.patch(path, { headers: this.headers(), data });
	}

	protected delete(path: string): Promise<APIResponse> {
		return this.request.delete(path, { headers: this.headers() });
	}

	/**
	 * Sends a body byte for byte (e.g. malformed JSON) for negative and security tests.
	 * A Buffer, not a string: Playwright JSON-encodes a string body when the content type is
	 * JSON, which would turn '{"broken' into the VALID JSON string "{\"broken".
	 */
	protected postRaw(path: string, body: string): Promise<APIResponse> {
		return this.request.post(path, {
			headers: this.headers({ 'Content-Type': 'application/json' }),
			data: Buffer.from(body, 'utf8'),
		});
	}
}
