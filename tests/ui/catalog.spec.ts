// The catalog in the browser: business cases B1-B6.
// Other tests add and remove books at the same time, so these tests check invariants
// ("every card is Fantasy", "prices are sorted", "only my book matches"), never global counts.
import { expect, test } from '../../fixtures';
import { isAscending, isDescending } from '../../helpers/ordering';
import { uniqueId } from '../../test-data/factories';
import { formatEuro, toCents } from '../../helpers/money';

test.describe('Catalog', () => {
	test('B1 @smoke searching part of a title shows only that book', async ({ books, catalogPage }) => {
		const book = await books.create({ price: 14.99 });
		await catalogPage.goto();

		await catalogPage.search(book.title.slice(-8).toUpperCase());

		await expect(catalogPage.resultsCount).toHaveText('1 book found');
		await expect(catalogPage.bookTitles).toHaveText([book.title]);
		await expect(catalogPage.cardPrice(book.title)).toHaveText('€14.99');
	});

	test('B1 searching part of an author shows only that book', async ({ books, catalogPage }) => {
		const author = `Writer ${uniqueId()}`;
		const book = await books.create({ author });
		await catalogPage.goto();

		await catalogPage.search(author.slice(3));

		await expect(catalogPage.resultsCount).toHaveText('1 book found');
		await expect(catalogPage.bookTitles).toHaveText([book.title]);
	});

	test('B2 filtering by genre shows only books of that genre', async ({ books, catalogPage }) => {
		const fantasy = await books.create({ genre: 'Fantasy' });
		await catalogPage.goto();

		await catalogPage.filterByGenre('Fantasy');

		await expect(catalogPage.bookCard(fantasy.title)).toBeVisible();
		await expect
			.poll(async () => [...new Set(await catalogPage.cardGenres().allTextContents())])
			.toEqual(['Fantasy']);
	});

	test('B3 sorting by price works in both directions', async ({ page, books, catalogPage }) => {
		await books.createMany([{ price: 1.11 }, { price: 88.88 }]);
		await catalogPage.goto();

		await catalogPage.sortBy('Price: low to high');
		await expect(page).toHaveURL(/sort=price-asc/);
		await expect.poll(async () => isAscending(await catalogPage.visiblePricesInCents())).toBe(true);

		await catalogPage.sortBy('Price: high to low');
		await expect(page).toHaveURL(/sort=price-desc/);
		await expect.poll(async () => isDescending(await catalogPage.visiblePricesInCents())).toBe(true);
	});

	test('B4 a search without matches says so', async ({ catalogPage }) => {
		await catalogPage.goto();

		await catalogPage.search(`no-such-book-${uniqueId()}`);

		await expect(catalogPage.resultsCount).toHaveText('0 books found');
		await expect(catalogPage.noResults).toBeVisible();
		await expect(catalogPage.bookCards).toHaveCount(0);
	});

	test('B5 a shared link restores the search, genre and sort', async ({ page, books, catalogPage }) => {
		const id = uniqueId();
		const [cheap, expensive] = await books.createMany([
			{ title: `Shared ${id} Cheap`, genre: 'Fantasy', price: 5 },
			{ title: `Shared ${id} Expensive`, genre: 'Fantasy', price: 50 },
			{ title: `Shared ${id} Other genre`, genre: 'History', price: 25 },
		]);
		if (!cheap || !expensive) throw new Error('Book setup failed');

		await catalogPage.goto({ search: id, genre: 'Fantasy', sort: 'price-desc' });

		await expect(catalogPage.searchInput).toHaveValue(id);
		await expect(catalogPage.genreSelect).toHaveValue('Fantasy');
		await expect(catalogPage.sortSelect).toHaveValue('price-desc');
		await expect(catalogPage.bookTitles).toHaveText([expensive.title, cheap.title]);
		await expect(page).toHaveURL(/genre=Fantasy/);
	});

	test('B6 an out-of-stock book is marked and cannot be added (catalog and details page)', async ({
		books,
		catalogPage,
		bookPage,
	}) => {
		const book = await books.create({ stock: 0 });
		await catalogPage.goto({ search: book.title });

		await expect(catalogPage.outOfStockBadge(book.title)).toBeVisible();
		await expect(catalogPage.cardAddButton(book.title)).toBeDisabled();
		await expect(catalogPage.addToCartButton(book.title)).toHaveCount(0);

		await bookPage.goto(book.id);
		await expect(bookPage.stock).toHaveText('Out of stock');
		await expect(bookPage.addToCartButton).toBeDisabled();
		await expect(bookPage.quantityInput).toBeDisabled();
	});

	test('B6 the details page shows price and stock of an available book', async ({ books, bookPage }) => {
		const book = await books.create({ price: 9.5, stock: 7 });

		await bookPage.goto(book.id);

		await expect(bookPage.heading).toHaveText(book.title);
		await expect(bookPage.price).toHaveText(formatEuro(toCents(9.5)));
		await expect(bookPage.stock).toHaveText('7 in stock');
		await expect(bookPage.addToCartButton).toBeEnabled();
	});

	test('G4 @edge an unknown book id shows "Book not found"', async ({ bookPage }) => {
		await bookPage.goto(999_999);
		await expect(bookPage.notFoundHeading).toBeVisible();
	});
});
