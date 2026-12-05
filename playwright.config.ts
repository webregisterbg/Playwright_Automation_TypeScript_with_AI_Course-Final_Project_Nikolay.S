// BookNest test framework configuration.
//
//   npx playwright test                          everything (api + performance + chrome + firefox)
//   npx playwright test --project=chrome         UI tests in Google Chrome only
//   npx playwright test --shard=1/2              first half of all tests (and --shard=2/2)
//   BASE_URL=https://other-host npx playwright test   run against an already running server
import { defineConfig, devices } from '@playwright/test';
import { env } from './config/env';

// Test files are routed to projects by folder and file name:
//   tests/api/**/*.spec.ts           -> "api"          (HTTP only, runs ONCE, no browser)
//   tests/security/**/*.api.spec.ts  -> "api"
//   tests/security/**/*.ui.spec.ts   -> "chrome" + "firefox"
//   tests/ui/**/*.spec.ts            -> "chrome" + "firefox"
//   tests/performance/**/*.spec.ts   -> "performance"  (runs ONCE)
// [\\/] matches both "/" and "\" so the patterns also work on Windows paths.
const API_SPECS = [/tests[\\/]api[\\/].+\.spec\.ts$/, /tests[\\/]security[\\/].+\.api\.spec\.ts$/];
const UI_SPECS = [/tests[\\/]ui[\\/].+\.spec\.ts$/, /tests[\\/]security[\\/].+\.ui\.spec\.ts$/];
const PERFORMANCE_SPECS = /tests[\\/]performance[\\/].+\.spec\.ts$/;

export default defineConfig({
	testDir: './tests',
	outputDir: './test-results',

	// Every test, also inside one file, may run at the same time as any other test.
	fullyParallel: true,
	forbidOnly: env.isCI,
	retries: env.isCI ? 2 : 0,
	// undefined = half of the CPU cores locally; fixed on CI for stable timings.
	workers: env.isCI ? 2 : undefined,
	timeout: 30_000,
	expect: { timeout: 5_000 },

	// Locally: an HTML report plus one line per test. On CI each shard writes a blob report
	// that `npx playwright merge-reports` combines into one HTML report.
	reporter: env.isCI
		? [['blob'], ['list']]
		: [['html', { open: 'never', title: 'BookNest test report' }], ['list']],

	use: {
		baseURL: env.baseUrl,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
		video: 'retain-on-failure',
		actionTimeout: 10_000,
		navigationTimeout: 15_000,
	},

	// Starts BookNest before the tests and stops it afterwards (data is reset on every start).
	// Skipped when BASE_URL points to a server that is already running somewhere else.
	webServer: env.usesExternalServer
		? undefined
		: {
				command: 'node app/server.mjs',
				url: `${env.baseUrl}/api/health`,
				reuseExistingServer: !env.isCI,
				env: { PORT: String(env.port) },
				timeout: 30_000,
				stdout: 'ignore',
				stderr: 'pipe',
			},

	projects: [
		{
			name: 'api',
			testMatch: API_SPECS,
		},
		{
			name: 'performance',
			testMatch: PERFORMANCE_SPECS,
			use: { ...devices['Desktop Chrome'], channel: 'chrome' },
		},
		{
			name: 'chrome',
			testMatch: UI_SPECS,
			// The installed Google Chrome. If it is missing: npx playwright install chrome
			use: { ...devices['Desktop Chrome'], channel: 'chrome' },
		},
		{
			name: 'firefox',
			testMatch: UI_SPECS,
			// Many Firefox instances at once make Firefox itself unstable (navigation timeouts,
			// "Protocol error" on context close), so this project gets its own, lower limit.
			workers: 3,
			use: { ...devices['Desktop Firefox'] },
		},
	],
});
