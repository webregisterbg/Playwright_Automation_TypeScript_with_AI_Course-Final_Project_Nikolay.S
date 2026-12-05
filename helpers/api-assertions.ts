// Reusable assertions for API tests. They live with the tests (not in the API clients),
// because checking business results is the job of tests, not of the clients.
import { expect, type APIResponse } from '@playwright/test';
import type { ApiErrorBody } from '../api/models';

/** Asserts the status code and returns the typed JSON body. */
export async function expectJson<T>(response: APIResponse, status: number): Promise<T> {
	expect(response.status(), `${response.url()} -> ${await response.text()}`).toBe(status);
	expect(response.headers()['content-type']).toContain('application/json');
	return (await response.json()) as T;
}

/** Asserts a documented BookNest error: the status code and `{ "error": message }` exactly. */
export async function expectApiError(response: APIResponse, status: number, message: string | RegExp): Promise<void> {
	const body = await expectJson<ApiErrorBody>(response, status);
	if (typeof message === 'string') {
		expect(body).toEqual({ error: message });
	} else {
		expect(Object.keys(body)).toEqual(['error']);
		expect(body.error).toMatch(message);
	}
}

/** Asserts a successful response without a body (204 No Content). */
export async function expectNoContent(response: APIResponse): Promise<void> {
	expect(response.status(), `${response.url()} -> ${await response.text()}`).toBe(204);
	expect(await response.text()).toBe('');
}

/** True when no value anywhere in the JSON has the key "password" or contains `secret`. */
export function containsSecret(body: unknown, secret: string): boolean {
	const json = JSON.stringify(body);
	return json.includes('"password"') || json.includes(secret);
}
