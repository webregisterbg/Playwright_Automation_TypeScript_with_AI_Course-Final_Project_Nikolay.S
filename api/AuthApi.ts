import type { APIResponse } from '@playwright/test';
import { BaseApi } from './BaseApi';
import type { LoginInput, RegisterInput } from './models';

/** POST /api/auth/register, /login, /logout and GET /api/auth/me */
export class AuthApi extends BaseApi {
	register(input: RegisterInput | Record<string, unknown>): Promise<APIResponse> {
		return this.post('/api/auth/register', input);
	}

	/** Sends the body as-is (e.g. malformed JSON or a JSON array). */
	registerRaw(body: string): Promise<APIResponse> {
		return this.postRaw('/api/auth/register', body);
	}

	login(input: LoginInput): Promise<APIResponse> {
		return this.post('/api/auth/login', input);
	}

	logout(): Promise<APIResponse> {
		return this.post('/api/auth/logout');
	}

	me(): Promise<APIResponse> {
		return this.get('/api/auth/me');
	}

	/** GET /api/auth/me with a custom Authorization header value (security tests). */
	meWithAuthorization(authorization: string): Promise<APIResponse> {
		return this.request.get('/api/auth/me', { headers: { Authorization: authorization } });
	}
}
