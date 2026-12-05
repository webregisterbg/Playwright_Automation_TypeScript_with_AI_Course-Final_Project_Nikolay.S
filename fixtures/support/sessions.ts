// Logged-in identities for tests: register and log in through the API (fast), and hand the
// token to the browser the same way the app stores it (localStorage), so UI tests skip the
// login form unless the login form is what they test.
import type { APIRequestContext, Page } from '@playwright/test';
import { AuthApi } from '../../api/AuthApi';
import { BookNestApi } from '../../api/BookNestApi';
import type { LoginResponse, RegisterInput, User } from '../../api/models';
import { readJson } from '../../api/readJson';
import type { Credentials } from '../../config/env';
import { buildCustomer } from '../../test-data/factories';

/** Keys used by app/public/app.js (`session.save`). */
export const SESSION_STORAGE_KEYS = {
	token: 'booknest.token',
	user: 'booknest.user',
} as const;

/** One logged-in identity: who it is, its token, and API clients that act as that identity. */
export interface Session {
	user: User;
	token: string;
	credentials: Credentials;
	api: BookNestApi;
}

export async function logIn(request: APIRequestContext, credentials: Credentials): Promise<Session> {
	const body = await readJson<LoginResponse>(await new AuthApi(request).login(credentials), 200);
	return { user: body.user, token: body.token, credentials, api: new BookNestApi(request, body.token) };
}

/** Registers a brand-new unique customer and logs it in. */
export async function registerCustomer(
	request: APIRequestContext,
	overrides: Partial<RegisterInput> = {},
): Promise<Session> {
	const input = buildCustomer(overrides);
	await readJson<User>(await new AuthApi(request).register(input), 201);
	return logIn(request, { email: input.email, password: input.password });
}

/**
 * Makes the browser logged in as `session` without the login form: opens a lightweight
 * same-origin page and writes the token exactly like app.js does after a real login.
 * (Not addInitScript: that would write the token again after every navigation and undo a logout.)
 */
export async function injectSession(page: Page, session: Pick<Session, 'token' | 'user'>): Promise<void> {
	await page.goto('/login');
	await page.evaluate(
		({ keys, token, user }) => {
			localStorage.setItem(keys.token, token);
			localStorage.setItem(keys.user, user);
		},
		{ keys: SESSION_STORAGE_KEYS, token: session.token, user: JSON.stringify(session.user) },
	);
}
