// Money helpers for EXPECTED values. Like the BookNest server, they work in whole cents, so
// expected totals never suffer from floating point errors such as 0.1 + 0.2.

/** 14.99 -> 1499 */
export function toCents(euros: number): number {
	return Math.round(euros * 100);
}

/** 1499 -> "€14.99" (the format the BookNest UI uses: euro sign, two decimals, no spaces) */
export function formatEuro(cents: number): string {
	return `€${(cents / 100).toFixed(2)}`;
}

/** 1499 -> 14.99 (the format the BookNest API uses) */
export function toEuros(cents: number): number {
	return cents / 100;
}

/**
 * The promo discount in cents, rounded to the nearest cent (half up), as the assignment README specifies:
 * "The discount is rounded to the cent".
 */
export function discountCents(subtotalCents: number, percent: number): number {
	return Math.round((subtotalCents * percent) / 100);
}

/** "€1,234.50" or "€14.99" -> 1499. Used to read prices shown in the UI for ordering checks. */
export function parseEuroToCents(text: string): number {
	const numeric = text.replace(/[^\d.]/g, '');
	if (numeric === '') throw new Error(`Cannot read a price from "${text}"`);
	return Math.round(Number(numeric) * 100);
}
