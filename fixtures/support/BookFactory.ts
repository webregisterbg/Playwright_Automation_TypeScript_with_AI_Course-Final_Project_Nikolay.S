// Creates books that belong to ONE test: unique title and author, known price and stock.
// Tests never change seeded books, so parallel tests cannot steal each other's stock.
import type { BooksApi } from '../../api/BooksApi';
import type { Book, NewBookInput } from '../../api/models';
import { readJson } from '../../api/readJson';
import { buildBook } from '../../test-data/factories';
import type { TestDataRegistry } from './TestDataRegistry';

export class BookFactory {
	constructor(
		private readonly adminBooks: BooksApi,
		private readonly registry: TestDataRegistry,
	) {}

	/** Creates a fresh book as the admin and schedules it for deletion after the test. */
	async create(overrides: Partial<NewBookInput> = {}): Promise<Book> {
		const book = await readJson<Book>(await this.adminBooks.create(buildBook(overrides)), 201);
		this.registry.trackBook(book.id);
		return book;
	}

	/** Creates several fresh books at once. */
	async createMany(overrides: Partial<NewBookInput>[]): Promise<Book[]> {
		return Promise.all(overrides.map((override) => this.create(override)));
	}

	/** Registers a book created another way (e.g. through the admin UI) for cleanup. */
	track(bookId: number): void {
		this.registry.trackBook(bookId);
	}

	/** Current state of a book (e.g. stock after an order). */
	async get(bookId: number): Promise<Book> {
		return readJson<Book>(await this.adminBooks.getById(bookId), 200);
	}

	/** Finds a book by its exact title, e.g. after the admin UI created it. */
	async findByTitle(title: string): Promise<Book | undefined> {
		const books = await readJson<Book[]>(await this.adminBooks.list({ search: title }), 200);
		return books.find((book) => book.title === title);
	}
}
