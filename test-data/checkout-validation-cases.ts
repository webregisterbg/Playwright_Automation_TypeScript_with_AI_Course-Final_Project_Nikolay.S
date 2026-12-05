// Data-driven checkout validation (business case D5).
// Messages come from POST /api/orders in app/server.mjs; the checkout page shows them as-is.
import type { ShippingAddress } from '../api/models';

export const CHECKOUT_ERRORS = {
	fullName: 'Full name is required',
	address: 'Address is required',
	city: 'City is required',
	postcode: 'Postcode must be exactly 4 digits',
} as const;

export interface InvalidShippingCase {
	name: string;
	overrides: Partial<ShippingAddress>;
	expectedError: string;
}

/** Shown in the UI: one per required field plus the postcode format. */
export const invalidShippingUiCases: InvalidShippingCase[] = [
	{ name: 'missing full name', overrides: { fullName: '' }, expectedError: CHECKOUT_ERRORS.fullName },
	{ name: 'postcode with a letter', overrides: { postcode: '12a4' }, expectedError: CHECKOUT_ERRORS.postcode },
	{ name: 'postcode with 5 digits', overrides: { postcode: '12345' }, expectedError: CHECKOUT_ERRORS.postcode },
];

/** Postcode boundaries and blank fields, checked through the API. */
export const invalidShippingApiCases: InvalidShippingCase[] = [
	{ name: 'address of only spaces', overrides: { address: '   ' }, expectedError: CHECKOUT_ERRORS.address },
	{ name: 'missing city', overrides: { city: '' }, expectedError: CHECKOUT_ERRORS.city },
	{ name: 'postcode with 3 digits', overrides: { postcode: '123' }, expectedError: CHECKOUT_ERRORS.postcode },
];
