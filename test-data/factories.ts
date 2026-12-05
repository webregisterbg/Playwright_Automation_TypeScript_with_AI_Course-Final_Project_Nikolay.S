// Test data factories. Every call returns UNIQUE data (randomUUID), so parallel tests and
// repeated runs (--repeat-each) never collide on the shared in-memory server.
import { randomUUID } from 'node:crypto';
import type { NewBookInput, RegisterInput, ShippingAddress } from '../api/models';

/** A short unique token, e.g. "3f9c2a1b7d4e". */
export function uniqueId(): string {
	return randomUUID().replace(/-/g, '').slice(0, 12);
}

/** A valid new customer: name >= 2 chars, valid email, password >= 8 chars with a number. */
export function buildCustomer(overrides: Partial<RegisterInput> = {}): RegisterInput {
	const id = uniqueId();
	return {
		name: `QA Customer ${id}`,
		email: `qa.customer.${id}@booknest.test`,
		password: `Pass${id}1`,
		...overrides,
	};
}

/**
 * A valid new book with a unique title and author, so a search for either finds exactly
 * this book. Price and stock are explicit, so the expected money values are known.
 */
export function buildBook(overrides: Partial<NewBookInput> = {}): NewBookInput {
	const id = uniqueId();
	return {
		title: `QA Book ${id}`,
		author: `QA Author ${id}`,
		genre: 'Kids',
		price: 12.5,
		stock: 20,
		description: `Test book ${id} created by the automation suite.`,
		...overrides,
	};
}

/** A valid shipping address (postcode is exactly 4 digits). */
export function buildShipping(overrides: Partial<ShippingAddress> = {}): ShippingAddress {
	const id = uniqueId();
	return {
		fullName: `QA Receiver ${id}`,
		address: `${id.slice(0, 3)} Test Street`,
		city: 'Sofia',
		postcode: '1000',
		...overrides,
	};
}
