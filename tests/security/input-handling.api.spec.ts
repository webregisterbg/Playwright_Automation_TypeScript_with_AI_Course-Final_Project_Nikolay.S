// Hostile and malformed input: bad JSON bodies (G3), injection in queries, path traversal on the
// static file server, and the known money-rounding defect BUG-1.
import type { Book } from '../../api/models';
import { accounts } from '../../config/env';
import { expect, test } from '../../fixtures';
import { expectApiError, expectJson } from '../../helpers/api-assertions';
import { buildBook } from '../../test-data/factories';

test.describe('Input handling @security', () => {
	test.describe('G3 malformed request bodies', () => {
		const badBodies = [
			{ name: 'broken JSON', body: '{"name": "Maria", ', error: 'Body must be valid JSON' },
			{ name: 'a JSON array', body: '[{"name": "Maria"}]', error: 'Body must be a JSON object' },
			{ name: 'JSON null', body: 'null', error: 'Body must be a JSON object' },
			{ name: 'a JSON string', body: '"hello"', error: 'Body must be a JSON object' },
		];

		for (const { name, body, error } of badBodies) {
			test(`G3 ${name} is rejected with 400 and a clean message (no stack trace)`, async ({ guestApi }) => {
				const response = await guestApi.auth.registerRaw(body);
				await expectApiError(response, 400, error);
			});
		}
	});

	test.describe('Injection in query strings', () => {
		const payloads = ["' OR '1'='1", '<script>alert(1)</script>', '%00', '.*', '"; DROP TABLE books; --'];

		for (const payload of payloads) {
			test(`a search for ${JSON.stringify(payload)} is treated as plain text`, async ({ guestApi }) => {
				const found = await expectJson<Book[]>(await guestApi.books.list({ search: payload }), 200);
				expect(found).toEqual([]);
			});
		}

		test('an injected genre value matches nothing', async ({ guestApi }) => {
			const found = await expectJson<Book[]>(await guestApi.books.list({ genre: "Fantasy' OR '1'='1" }), 200);
			expect(found).toEqual([]);
		});
	});

	test.describe('Path traversal on the static file server', () => {
		const forbiddenPaths = [
			'/server.mjs',
			'/..%2Fserver.mjs',
			'/..%2F..%2Fpackage.json',
			'/%2e%2e%2fserver.mjs',
			'/public/..%2F..%2Fserver.mjs',
		];

		for (const path of forbiddenPaths) {
			test(`${path} returns 404 and never the server source`, async ({ guestApi }) => {
				const response = await guestApi.system.getPath(path);
				const text = await response.text();

				expect(response.status()).toBe(404);
				expect(text).not.toContain('createServer');
				expect(text).not.toContain(accounts.admin.password);
				expect(JSON.parse(text)).toEqual({ error: expect.stringMatching(/^No route for GET \//) });
			});
		}

		test('control: an allowed static file is still served', async ({ guestApi }) => {
			const response = await guestApi.system.getPath('/app.js');
			expect(response.status()).toBe(200);
			expect(response.headers()['content-type']).toContain('text/javascript');
		});
	});

	test('G4 an unknown promo code returns 404 on the lookup endpoint', async ({ guestApi }) => {
		await expectApiError(await guestApi.system.promo('NOT-A-CODE'), 404, 'Promo code is not valid');
	});

	test('D3 a known promo code can be looked up in any letter case', async ({ guestApi }) => {
		const promo = await expectJson(await guestApi.system.promo('bookworm20'), 200);
		expect(promo).toEqual({ code: 'BOOKWORM20', percent: 20 });
	});

	test(
		'BUG-1 @edge a price that rounds to €0.00 must be rejected',
		{
			annotation: {
				type: 'issue',
				description:
					'BUG-1: POST /api/books accepts price 0.004 (it is > 0) but stores Math.round(0.004 * 100) = 0 cents, so the book is sold for €0.00 (app/server.mjs validateBook + applyBookInput).',
			},
		},
		async ({ admin, books }) => {
			// Known defect: this test is EXPECTED to fail until BUG-1 is fixed. Playwright reports it
			// as passed while the defect exists, and flags it as soon as the defect is fixed.
			test.fail();

			const response = await admin.api.books.create(buildBook({ price: 0.004 }));
			if (response.status() === 201) {
				const created = (await response.json()) as Book;
				books.track(created.id);
				expect(created.price, 'the stored price must never be €0.00').toBeGreaterThan(0);
			}
			expect(response.status(), 'a price below one cent must be rejected').toBe(400);
		},
	);
});
