// Turns an APIResponse into a typed body. Used by fixtures and setup steps, where a wrong
// status code means the PRECONDITION failed, so the error message must say why.
import type { APIResponse } from '@playwright/test';

export async function readJson<T>(response: APIResponse, expectedStatus: number): Promise<T> {
	if (response.status() !== expectedStatus) {
		throw new Error(
			`${response.url()} returned ${response.status()} (expected ${expectedStatus}): ${await response.text()}`,
		);
	}
	return (await response.json()) as T;
}

/** Like readJson, for responses without a body (204 No Content). */
export async function expectStatus(response: APIResponse, expectedStatus: number): Promise<void> {
	if (response.status() !== expectedStatus) {
		throw new Error(
			`${response.url()} returned ${response.status()} (expected ${expectedStatus}): ${await response.text()}`,
		);
	}
}
