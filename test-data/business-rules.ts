// The BookNest business rules from the course assignment README (section 2, "Business rules"), written down ONCE.
// Expected values in tests are derived from these constants, never copied from the app.
import { discountCents } from '../helpers/money';

export const SHIPPING_FEE_CENTS = 499; // "Shipping is €4.99"
export const FREE_SHIPPING_FROM_CENTS = 5000; // "free when subtotal minus discount is €50.00 or more"
export const MAX_QUANTITY_PER_BOOK = 10; // "Quantity per book: 1 to 10"

export const GENRES = ['Fiction', 'Fantasy', 'Science', 'History', 'Technology', 'Kids'] as const;
export type Genre = (typeof GENRES)[number];

export const PROMO_CODES = {
	WELCOME10: 10,
	BOOKWORM20: 20,
} as const;
export type PromoCode = keyof typeof PROMO_CODES;

export const SORT_OPTIONS = ['title', 'price-asc', 'price-desc', 'rating'] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];

export interface ExpectedSummary {
	subtotalCents: number;
	discountCents: number;
	shippingCents: number;
	totalCents: number;
	itemCount: number;
}

/**
 * Expected price summary for a set of cart lines, following the documented order of the rules:
 * subtotal -> minus the discount (rounded to the cent) -> shipping decided on what is left.
 */
export function expectedSummary(lines: { priceCents: number; quantity: number }[], promoPercent = 0): ExpectedSummary {
	const subtotal = lines.reduce((sum, line) => sum + line.priceCents * line.quantity, 0);
	const discount = discountCents(subtotal, promoPercent);
	const afterDiscount = subtotal - discount;
	const shipping = lines.length === 0 || afterDiscount >= FREE_SHIPPING_FROM_CENTS ? 0 : SHIPPING_FEE_CENTS;
	return {
		subtotalCents: subtotal,
		discountCents: discount,
		shippingCents: shipping,
		totalCents: afterDiscount + shipping,
		itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
	};
}
