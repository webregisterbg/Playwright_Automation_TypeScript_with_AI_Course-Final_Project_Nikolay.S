// Catalog and book management through the API: business cases B1-B3, B6, F2-F4, G1, G3, G4.
import type { Book, Cart } from '../../api/models';
import { expect, test } from '../../fixtures';
import { expectApiError, expectJson, expectNoContent } from '../../helpers/api-assertions';
import { isAscending, isDescending } from '../../helpers/ordering';
import { BOOK_ERRORS, invalidBookApiCases, invalidBookCases } from '../../test-data/book-validation-cases';
import { GENRES, SORT_OPTIONS } from '../../test-data/business-rules';
import { buildBook, uniqueId } from '../../test-data/factories';
import { toCents } from '../../helpers/money';

test.describe('Catalog API (public)', () => {
	test('G1 @smoke lists the six genres', async ({ guestApi }) => {
		const genres = await expectJson<string[]>(await guestApi.books.genres(), 200);
		expect(genres).toEqual([...GENRES]);
	});

	test('G1 a book has the documented shape', async ({ guestApi, books }) => {
		const created = await books.create({ price: 14.99, stock: 3 });
		const book = await expectJson<Book>(await guestApi.books.getById(created.id), 200);
		expect(book).toEqual({
			id: created.id,
			title: created.title,
			author: created.author,
			genre: 'Kids',
			price: 14.99,
			stock: 3,
			inStock: true,
			rating: 0,
			description: created.description,
		});
	});

	test('B1 search matches part of the title, in any letter case, and only that book', async ({ guestApi, books }) => {
		const book = await books.create();
		const fragment = book.title.slice(-8).toUpperCase();

		const found = await expectJson<Book[]>(await guestApi.books.list({ search: fragment }), 200);
		expect(found.map((b) => b.id)).toEqual([book.id]);
	});

	test('B1 search matches part of the author', async ({ guestApi, books }) => {
		const author = `Writer ${uniqueId()}`;
		const book = await books.create({ author });

		const found = await expectJson<Book[]>(await guestApi.books.list({ search: author.slice(2) }), 200);
		expect(found.map((b) => b.id)).toEqual([book.id]);
	});

	test('B1 @edge search ignores surrounding spaces', async ({ guestApi, books }) => {
		const book = await books.create();
		const found = await expectJson<Book[]>(await guestApi.books.list({ search: `   ${book.title}   ` }), 200);
		expect(found.map((b) => b.id)).toEqual([book.id]);
	});

	test('B2 genre filter returns only books of that genre, including a new one', async ({ guestApi, books }) => {
		const fantasy = await books.create({ genre: 'Fantasy' });
		const found = await expectJson<Book[]>(await guestApi.books.list({ genre: 'Fantasy' }), 200);

		expect(found.length).toBeGreaterThan(0);
		expect(new Set(found.map((b) => b.genre))).toEqual(new Set(['Fantasy']));
		expect(found.map((b) => b.id)).toContain(fantasy.id);
	});

	test('B2 @edge search and genre filter combine (AND)', async ({ guestApi, books }) => {
		const id = uniqueId();
		const [fantasy] = await books.createMany([
			{ title: `Combined ${id} One`, genre: 'Fantasy' },
			{ title: `Combined ${id} Two`, genre: 'History' },
		]);
		const found = await expectJson<Book[]>(await guestApi.books.list({ search: id, genre: 'Fantasy' }), 200);
		expect(found.map((b) => b.id)).toEqual([fantasy?.id]);
	});

	test('B2 @edge an unknown genre returns an empty list, not an error', async ({ guestApi }) => {
		const found = await expectJson<Book[]>(await guestApi.books.list({ genre: 'Poetry' }), 200);
		expect(found).toEqual([]);
	});

	test.describe('B3 sorting', () => {
		test('B3 price-asc returns prices from low to high', async ({ guestApi, books }) => {
			await books.createMany([{ price: 3.33 }, { price: 99.99 }]);
			const found = await expectJson<Book[]>(await guestApi.books.list({ sort: 'price-asc' }), 200);
			expect(isAscending(found.map((b) => toCents(b.price)))).toBe(true);
		});

		test('B3 price-desc returns prices from high to low', async ({ guestApi, books }) => {
			await books.createMany([{ price: 3.33 }, { price: 99.99 }]);
			const found = await expectJson<Book[]>(await guestApi.books.list({ sort: 'price-desc' }), 200);
			expect(isDescending(found.map((b) => toCents(b.price)))).toBe(true);
		});

		test('B3 rating returns the best rated first', async ({ guestApi }) => {
			const found = await expectJson<Book[]>(await guestApi.books.list({ sort: 'rating' }), 200);
			expect(isDescending(found.map((b) => b.rating))).toBe(true);
		});

		test('B3 title is the default sort (A-Z)', async ({ guestApi }) => {
			const byDefault = await expectJson<Book[]>(await guestApi.books.list(), 200);
			const titles = byDefault.map((b) => b.title);
			expect(titles).toEqual([...titles].sort((a, b) => a.localeCompare(b)));
		});

		test('G3 an unknown sort is rejected with the list of valid values', async ({ guestApi }) => {
			const response = await guestApi.books.list({ sort: 'cheapest' });
			await expectApiError(response, 400, `sort must be one of: ${SORT_OPTIONS.join(', ')}`);
		});
	});

	test.describe('G4 not found', () => {
		test('G4 an unknown book id returns 404', async ({ guestApi }) => {
			await expectApiError(await guestApi.books.getById(999_999), 404, 'Book 999999 not found');
		});

		test('G4 @edge a non-numeric book id returns 404', async ({ guestApi }) => {
			await expectApiError(await guestApi.books.getById('abc'), 404, 'Book abc not found');
		});

		test('G4 an unknown route returns 404 with the method and path', async ({ guestApi }) => {
			await expectApiError(await guestApi.system.getPath('/api/does-not-exist'), 404, 'No route for GET /api/does-not-exist');
		});
	});
});

test.describe('Book management API (admin)', () => {
	test('G1 @smoke create returns 201 with a Location header that points to the new book', async ({ admin, books }) => {
		const input = buildBook({ genre: 'Science', price: 21.5, stock: 7 });
		const response = await admin.api.books.create(input);
		const created = await expectJson<Book>(response, 201);
		books.track(created.id);

		expect(created).toMatchObject({ ...input, inStock: true, rating: 0 });
		const location = response.headers()['location'];
		expect(location).toBe(`/api/books/${created.id}`);
		expect(await expectJson<Book>(await admin.api.books.getByLocation(location as string), 200)).toEqual(created);
	});

	test('F1 a new book is visible in the public catalog right away', async ({ guestApi, books }) => {
		const book = await books.create();
		const found = await expectJson<Book[]>(await guestApi.books.list({ search: book.title }), 200);
		expect(found).toEqual([book]);
	});

	test('F1 @edge text fields are trimmed when a book is created', async ({ admin, books }) => {
		const id = uniqueId();
		const created = await expectJson<Book>(
			await admin.api.books.create(buildBook({ title: `  Trimmed ${id}  `, author: `  Author ${id}  ` })),
			201,
		);
		books.track(created.id);
		expect(created.title).toBe(`Trimmed ${id}`);
		expect(created.author).toBe(`Author ${id}`);
	});

	test.describe('F2 / G3 book validation', () => {
		for (const { name, overrides, expectedError } of [...invalidBookCases, ...invalidBookApiCases]) {
			test(`F2 rejects ${name} with "${expectedError}"`, async ({ admin, books }) => {
				const response = await admin.api.books.create({ ...buildBook(), ...overrides });
				if (response.status() === 201) books.track(((await response.json()) as Book).id);
				await expectApiError(response, 400, expectedError);
			});
		}

		test('F2 @edge an empty body lists every missing field at once', async ({ admin }) => {
			const response = await admin.api.books.create({});
			await expectApiError(response, 400, Object.values(BOOK_ERRORS).join('; '));
		});

		test('F2 @edge stock 0 is valid (an out-of-stock book can be listed)', async ({ books }) => {
			const book = await books.create({ stock: 0 });
			expect(book).toMatchObject({ stock: 0, inStock: false });
		});

		test('F2 @edge PATCH validates only the fields it sends', async ({ admin, books }) => {
			const book = await books.create({ price: 10 });

			const updated = await expectJson<Book>(await admin.api.books.update(book.id, { price: 11.25 }), 200);
			expect(updated).toEqual({ ...book, price: 11.25 });

			await expectApiError(await admin.api.books.update(book.id, { stock: -5 }), 400, BOOK_ERRORS.stock);
			expect(await books.get(book.id)).toEqual(updated);
		});

		test('G4 PATCH of an unknown book returns 404', async ({ admin }) => {
			await expectApiError(await admin.api.books.update(999_999, { stock: 1 }), 404, 'Book 999999 not found');
		});
	});

	test('F3 / B6 stock 0 marks a book out of stock and it can no longer be added to a cart', async ({
		admin,
		customer,
		books,
	}) => {
		const book = await books.create({ stock: 5 });

		const updated = await expectJson<Book>(await admin.api.books.update(book.id, { stock: 0 }), 200);
		expect(updated).toMatchObject({ stock: 0, inStock: false });

		const response = await customer.api.cart.addItem({ bookId: book.id, quantity: 1 });
		await expectApiError(response, 409, `"${book.title}" is out of stock`);
	});

	test('F4 @smoke delete returns 204, then the book is gone', async ({ admin, guestApi, books }) => {
		const book = await books.create();

		await expectNoContent(await admin.api.books.remove(book.id));

		await expectApiError(await guestApi.books.getById(book.id), 404, `Book ${book.id} not found`);
		const found = await expectJson<Book[]>(await guestApi.books.list({ search: book.title }), 200);
		expect(found).toEqual([]);
	});

	test('F4 @edge deleting a book twice returns 404 the second time', async ({ admin, books }) => {
		const book = await books.create();
		await expectNoContent(await admin.api.books.remove(book.id));
		await expectApiError(await admin.api.books.remove(book.id), 404, `Book ${book.id} not found`);
	});

	test('F4 @edge deleting a book removes it from every cart', async ({ admin, createCustomer, books, shop }) => {
		const [deleted, kept] = await books.createMany([{ price: 10 }, { price: 5 }]);
		if (!deleted || !kept) throw new Error('Book setup failed');
		const [first, second] = await Promise.all([createCustomer(), createCustomer()]);
		if (!first || !second) throw new Error('Customer setup failed');
		await shop.fillCart(first, [{ book: deleted, quantity: 2 }, { book: kept }]);
		await shop.fillCart(second, [{ book: deleted }]);

		await expectNoContent(await admin.api.books.remove(deleted.id));

		const firstCart = await expectJson<Cart>(await first.api.cart.getCart(), 200);
		expect(firstCart.items.map((item) => item.bookId)).toEqual([kept.id]);
		expect(firstCart).toMatchObject({ itemCount: 1, subtotal: 5, total: 9.99 });
		const secondCart = await expectJson<Cart>(await second.api.cart.getCart(), 200);
		expect(secondCart).toMatchObject({ items: [], itemCount: 0, total: 0 });
	});
});
