// Page load timings from the browser's own Navigation Timing API (no extra tools needed).
import { performanceBudgets } from '../../config/env';
import { expect, test } from '../../fixtures';

interface PageTimings {
	domContentLoadedMs: number;
	loadMs: number;
	/** Time from the start of the navigation until the catalog showed its results. */
	readyMs: number;
}

test.describe('Page performance @performance', () => {
	test('the catalog loads and shows its results within budget', async ({ page, catalogPage }, testInfo) => {
		await catalogPage.goto();

		const timings = await page.evaluate((): PageTimings => {
			const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
			return {
				domContentLoadedMs: Math.round(navigation?.domContentLoadedEventEnd ?? Number.NaN),
				loadMs: Math.round(navigation?.loadEventEnd ?? Number.NaN),
				readyMs: Math.round(performance.now()),
			};
		});
		await testInfo.attach('catalog-timings.json', { body: JSON.stringify(timings, null, 2), contentType: 'application/json' });

		await expect(catalogPage.bookCards.first()).toBeVisible();
		expect(timings.domContentLoadedMs).toBeLessThanOrEqual(performanceBudgets.pageDomContentLoadedMs);
		expect(timings.readyMs).toBeLessThanOrEqual(performanceBudgets.catalogReadyMs);
	});

	test('a search answers within the API budget, measured from the browser', async ({ page, catalogPage, books }, testInfo) => {
		const book = await books.create();
		await catalogPage.goto();

		const start = Date.now();
		await catalogPage.search(book.title);
		await expect(catalogPage.resultsCount).toHaveText('1 book found');
		const searchMs = Date.now() - start;

		await testInfo.attach('catalog-search.json', { body: JSON.stringify({ searchMs }), contentType: 'application/json' });
		expect(searchMs).toBeLessThanOrEqual(performanceBudgets.catalogReadyMs);
		await expect(page).toHaveURL(/search=/);
	});
});
