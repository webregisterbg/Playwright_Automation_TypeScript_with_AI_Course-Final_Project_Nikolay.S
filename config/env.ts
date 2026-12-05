// Single source of environment configuration. Tests and fixtures never hardcode URLs, ports
// or credentials: they read them from here, and every value can be overridden from the shell.
//
//   BASE_URL=https://staging.example.com npx playwright test   -> run against another server
//   PORT=4000 npx playwright test                              -> local server on another port

function numberFromEnv(name: string, fallback: number): number {
	const raw = process.env[name];
	if (raw === undefined || raw.trim() === '') return fallback;
	const value = Number(raw);
	if (!Number.isFinite(value) || value <= 0) {
		throw new Error(`Environment variable ${name} must be a positive number, got "${raw}"`);
	}
	return value;
}

const port = numberFromEnv('PORT', 3003);

export const env = {
	/** Port of the local BookNest server started by `webServer`. */
	port,
	/** Origin of the system under test. Set BASE_URL to test an already running server. */
	baseUrl: (process.env.BASE_URL ?? `http://localhost:${port}`).replace(/\/+$/, ''),
	/** True when BASE_URL points to an external server, so Playwright must not start the app. */
	usesExternalServer: Boolean(process.env.BASE_URL),
	isCI: Boolean(process.env.CI),
} as const;

export interface Credentials {
	email: string;
	password: string;
}

/**
 * Accounts that exist on every fresh BookNest server (documented in the course assignment README).
 * Customers used by tests are NOT listed here: every test registers its own unique customer.
 */
export const accounts = {
	admin: {
		email: process.env.ADMIN_EMAIL ?? 'admin@booknest.test',
		password: process.env.ADMIN_PASSWORD ?? 'Admin123!',
	},
} as const satisfies Record<string, Credentials>;

/**
 * Performance budgets in milliseconds. The defaults are generous on purpose: the suite runs
 * fully parallel, so the server is under load from other tests while these are measured.
 * Tighten them for a dedicated performance run, e.g. PERF_API_P95_MS=150.
 */
export const performanceBudgets = {
	apiMedianMs: numberFromEnv('PERF_API_MEDIAN_MS', 300),
	apiP95Ms: numberFromEnv('PERF_API_P95_MS', 1000),
	concurrentBatchMs: numberFromEnv('PERF_CONCURRENT_BATCH_MS', 5000),
	pageDomContentLoadedMs: numberFromEnv('PERF_PAGE_DCL_MS', 3000),
	catalogReadyMs: numberFromEnv('PERF_CATALOG_READY_MS', 5000),
} as const;
