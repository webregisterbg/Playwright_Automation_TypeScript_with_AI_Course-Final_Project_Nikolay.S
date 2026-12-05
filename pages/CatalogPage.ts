import type { Locator, Page } from '@playwright/test';
import type { BookQuery } from '../api/models';
import { parseEuroToCents } from '../helpers/money';
import { BasePage } from './BasePage';

/** The catalog at "/": search, genre filter, sort and "Add to cart" (app/public/index.html). */
export class CatalogPage extends BasePage {
	readonly searchInput: Locator;
	readonly genreSelect: Locator;
	readonly sortSelect: Locator;
	readonly searchButton: Locator;
	readonly resultsCount: Locator;
	readonly bookCards: Locator;
	readonly bookTitles: Locator;
	readonly noResults: Locator;

	constructor(page: Page) {
		super(page);
		this.searchInput = page.getByLabel('Search');
		this.genreSelect = page.getByLabel('Genre');
		this.sortSelect = page.getByLabel('Sort by');
		this.searchButton = page.getByRole('button', { name: 'Search', exact: true });
		this.resultsCount = page.getByTestId('results-count');
		this.bookCards = page.getByTestId('book-card');
		this.bookTitles = this.bookCards.getByRole('heading');
		this.noResults = page.getByText('No books match your search.', { exact: true });
	}

	/**
	 * Opens the catalog, optionally with filters in the URL (e.g. a shared link), and waits
	 * until the first results are rendered. Controls are disabled until then.
	 */
	async goto(query: BookQuery = {}): Promise<void> {
		const params = new URLSearchParams();
		for (const [key, value] of Object.entries(query)) if (value !== undefined) params.set(key, value);
		const search = params.toString();
		await this.page.goto(search ? `/?${search}` : '/');
		await this.waitForResults();
	}

	/** Waits until the results line says "N book(s) found". */
	async waitForResults(): Promise<void> {
		await this.resultsCount.filter({ hasText: /found$/ }).waitFor();
	}

	async search(text: string): Promise<void> {
		await this.searchInput.fill(text);
		await this.reloadingResults(() => this.searchButton.click());
	}

	async filterByGenre(genre: string): Promise<void> {
		await this.reloadingResults(() => this.genreSelect.selectOption({ label: genre }));
	}

	/** Sorts by the visible option text, e.g. "Price: low to high". */
	async sortBy(label: 'Title (A-Z)' | 'Price: low to high' | 'Price: high to low' | 'Best rated'): Promise<void> {
		await this.reloadingResults(() => this.sortSelect.selectOption({ label }));
	}

	/**
	 * Runs an action that makes the catalog load new results and waits for that /api/books
	 * response. Without it, the OLD "N books found" text could be read as the new result.
	 */
	private async reloadingResults(action: () => Promise<unknown>): Promise<void> {
		const response = this.page.waitForResponse(
			(res) => new URL(res.url()).pathname === '/api/books' && res.request().method() === 'GET',
		);
		await action();
		await response;
	}

	/** The card of one book, found by its exact title. */
	bookCard(title: string): Locator {
		return this.bookCards.filter({ has: this.page.getByRole('heading', { name: title, exact: true }) });
	}

	/** The enabled "Add to cart" button of an in-stock book. */
	addToCartButton(title: string): Locator {
		return this.page.getByRole('button', { name: `Add ${title} to cart`, exact: true });
	}

	/** The (disabled) "Add to cart" button inside a book card, present for in- and out-of-stock books. */
	cardAddButton(title: string): Locator {
		return this.bookCard(title).getByRole('button');
	}

	outOfStockBadge(title: string): Locator {
		return this.bookCard(title).getByText('Out of stock', { exact: true });
	}

	/** Genre badges of all visible cards (the "Out of stock" badge is excluded). */
	cardGenres(): Locator {
		return this.bookCards.locator('.badge:not(.out)');
	}

	cardPrice(title: string): Locator {
		return this.bookCard(title).getByTestId('book-price');
	}

	async addToCart(title: string): Promise<void> {
		await this.addToCartButton(title).click();
	}

	async openBook(title: string): Promise<void> {
		await this.bookCard(title).getByRole('link', { name: title, exact: true }).click();
	}

	/** Visible card prices in cents, in display order (for sort checks). */
	async visiblePricesInCents(): Promise<number[]> {
		const texts = await this.bookCards.getByTestId('book-price').allTextContents();
		return texts.map(parseEuroToCents);
	}
}
