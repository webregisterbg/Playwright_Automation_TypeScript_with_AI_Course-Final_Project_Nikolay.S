// Data-driven admin book validation (business cases F2 / G3).
// Messages come from validateBook() in app/server.mjs.
import type { NewBookInput } from '../api/models';
import { GENRES } from './business-rules';

export const BOOK_ERRORS = {
	title: 'Title is required',
	author: 'Author is required',
	genre: `Genre must be one of: ${GENRES.join(', ')}`,
	price: 'Price must be a positive number',
	stock: 'Stock must be a whole number of 0 or more',
} as const;

export interface InvalidBookCase<Overrides = Record<string, unknown>> {
	name: string;
	/** Fields that override a valid unique book (API cases may use the wrong type on purpose). */
	overrides: Overrides;
	expectedError: string;
}

/** One invalid field per case. The UI shows the API message as-is. */
export const invalidBookCases: InvalidBookCase<Partial<NewBookInput>>[] = [
	{ name: 'missing title', overrides: { title: '' }, expectedError: BOOK_ERRORS.title },
	{ name: 'price of zero', overrides: { price: 0 }, expectedError: BOOK_ERRORS.price },
	{ name: 'negative stock', overrides: { stock: -1 }, expectedError: BOOK_ERRORS.stock },
];

/** Extra API-only cases that the HTML form cannot produce. */
export const invalidBookApiCases: InvalidBookCase[] = [
	{ name: 'unknown genre', overrides: { genre: 'Poetry' }, expectedError: BOOK_ERRORS.genre },
	{ name: 'price sent as a string', overrides: { price: '9.99' }, expectedError: BOOK_ERRORS.price },
	{ name: 'fractional stock', overrides: { stock: 1.5 }, expectedError: BOOK_ERRORS.stock },
	{ name: 'author made of spaces', overrides: { author: '   ' }, expectedError: BOOK_ERRORS.author },
];
