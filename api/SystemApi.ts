import type { APIResponse } from '@playwright/test';
import { BaseApi } from './BaseApi';

/** Health check, promo lookup and raw paths (unknown routes, static files, path traversal). */
export class SystemApi extends BaseApi {
	health(): Promise<APIResponse> {
		return this.get('/api/health');
	}

	promo(code: string): Promise<APIResponse> {
		return this.get(`/api/promo/${encodeURIComponent(code)}`);
	}

	/** GET any path exactly as given, for 404 and path traversal checks. */
	getPath(path: string): Promise<APIResponse> {
		return this.get(path);
	}
}
