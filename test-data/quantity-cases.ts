// Data-driven cart quantity validation (business case C4, edge cases).
// Rule: "Quantity per book: 1 to 10" -> anything else (0, 11, 1.5, "2") is a 400.

export const QUANTITY_ERROR = 'Quantity must be a whole number from 1 to 10';

export const invalidQuantityCases: { name: string; quantity: unknown }[] = [
	{ name: 'zero', quantity: 0 },
	{ name: 'eleven (one above the limit)', quantity: 11 },
	{ name: 'a fraction', quantity: 1.5 },
	{ name: 'a numeric string', quantity: '2' },
	{ name: 'a negative number', quantity: -1 },
];

export const validQuantityBoundaries = [1, 10] as const;
