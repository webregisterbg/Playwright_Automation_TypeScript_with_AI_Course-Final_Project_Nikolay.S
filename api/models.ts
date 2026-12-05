// Typed request and response models of the BookNest REST API (course assignment README, "API reference").
// Prices in the API are euros with up to 2 decimals (14.99).

export type Role = 'admin' | 'customer';

export interface User {
	id: number;
	name: string;
	email: string;
	role: Role;
}

export interface RegisterInput {
	name: string;
	email: string;
	password: string;
}

export interface LoginInput {
	email: string;
	password: string;
}

export interface LoginResponse {
	token: string;
	user: User;
}

export interface Book {
	id: number;
	title: string;
	author: string;
	genre: string;
	price: number;
	stock: number;
	inStock: boolean;
	rating: number;
	description: string;
}

export interface NewBookInput {
	title: string;
	author: string;
	genre: string;
	price: number;
	stock: number;
	description?: string;
}

export type UpdateBookInput = Partial<NewBookInput>;

export interface BookQuery {
	search?: string;
	genre?: string;
	sort?: string;
}

export interface Promo {
	code: string;
	percent: number;
}

export interface PriceSummary {
	subtotal: number;
	discountPercent: number;
	discount: number;
	shipping: number;
	total: number;
}

export interface CartItem {
	bookId: number;
	title: string;
	price: number;
	quantity: number;
	lineTotal: number;
}

export interface Cart extends PriceSummary {
	items: CartItem[];
	itemCount: number;
}

export interface AddCartItemInput {
	bookId: number;
	quantity?: number;
}

export interface ShippingAddress {
	fullName: string;
	address: string;
	city: string;
	postcode: string;
}

export interface PlaceOrderInput {
	shipping: ShippingAddress;
	promoCode?: string;
}

export type OrderStatus = 'placed' | 'cancelled';

export interface Order extends PriceSummary {
	id: number;
	userId: number;
	status: OrderStatus;
	createdAt: string;
	shippingAddress: ShippingAddress;
	promoCode: string | null;
	items: CartItem[];
}

export interface HealthResponse {
	status: string;
}

/** Every BookNest error response: `{ "error": "message" }`. */
export interface ApiErrorBody {
	error: string;
}
