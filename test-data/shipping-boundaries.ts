// Data-driven free-shipping boundary (business case D2). Expected values are written out
// explicitly from the rule "€4.99 shipping, free from €50.00 (subtotal minus discount)".

export interface ShippingBoundaryCase {
	name: string;
	/** Price of the one fresh book in the cart (quantity 1). */
	bookPrice: number;
	expected: {
		subtotal: string;
		shipping: string;
		total: string;
		hint: string;
	};
}

export const shippingBoundaryCases: ShippingBoundaryCase[] = [
	{
		name: 'one cent below the threshold pays shipping',
		bookPrice: 49.99,
		expected: { subtotal: '€49.99', shipping: '€4.99', total: '€54.98', hint: 'Add €0.01 more to get free shipping.' },
	},
	{
		name: 'exactly the threshold ships for free',
		bookPrice: 50,
		expected: { subtotal: '€50.00', shipping: 'FREE', total: '€50.00', hint: 'You get free shipping!' },
	},
	{
		name: 'one cent above the threshold ships for free',
		bookPrice: 50.01,
		expected: { subtotal: '€50.01', shipping: 'FREE', total: '€50.01', hint: 'You get free shipping!' },
	},
];
