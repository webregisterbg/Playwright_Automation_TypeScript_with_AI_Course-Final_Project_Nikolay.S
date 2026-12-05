// DEVELOPMENT: "BookNest" - the online bookstore used for the final course project.
//
// Node's built-in `http` module only: no dependencies, no database, no internet.
// All data lives in memory and is RESET EVERY TIME THE SERVER RESTARTS.
//
// Start it:   npm run start:final        ->  http://localhost:3003
// Port:       PORT=4000 npm run start:final
//
// The full API reference is in ../README.md.

import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const PORT = Number(process.env.PORT ?? 3003);
const PUBLIC_DIR = join(import.meta.dirname, 'public');

// ---------------------------------------------------------------------------------------
// 1. BUSINESS RULES
// ---------------------------------------------------------------------------------------
const FREE_SHIPPING_FROM_CENTS = 5000; // orders of €50.00 or more (after discount) ship for free
const SHIPPING_CENTS = 499;
const MAX_QUANTITY_PER_BOOK = 10;
const PROMO_CODES = { WELCOME10: 10, BOOKWORM20: 20 };
const GENRES = ['Fiction', 'Fantasy', 'Science', 'History', 'Technology', 'Kids'];

// ---------------------------------------------------------------------------------------
// 2. IN-MEMORY DATA. Demo credentials only: never store real passwords like this.
// ---------------------------------------------------------------------------------------
let nextUserId = 1;
const users = [
	{ id: nextUserId++, name: 'Admin', email: 'admin@booknest.test', password: 'Admin123!', role: 'admin' },
	{ id: nextUserId++, name: 'Maria Petrova', email: 'customer@booknest.test', password: 'Customer123!', role: 'customer' },
];

// Prices are stored in CENTS (whole numbers) so sums never get float errors like 0.1 + 0.2.
// They are turned back into euros (e.g. 14.99) only when sent to the browser.
let nextBookId = 1;
const books = [
	['The Silent Harbor', 'Elena Marsh', 'Fiction', 14.99, 25, 4.2],
	['Letters from Plovdiv', 'Ivan Georgiev', 'Fiction', 11.5, 12, 4.6],
	['Midnight Library Cats', 'Rosa Bell', 'Fiction', 9.99, 0, 3.9],
	['Dragons of the North', 'K. L. Storm', 'Fantasy', 18.0, 30, 4.8],
	['The Glass Crown', 'Mira Vale', 'Fantasy', 16.49, 8, 4.1],
	['A Short History of Stars', 'Dr. Paul Kent', 'Science', 22.9, 15, 4.5],
	['Tiny Machines Inside You', 'Nora Quist', 'Science', 19.99, 3, 4.0],
	['Empires of Salt', 'Thomas Reed', 'History', 27.5, 10, 4.3],
	['The Thracian Gold', 'Dimitar Kolev', 'History', 24.0, 6, 4.7],
	['Testing Web Apps with Playwright', 'Ada Tester', 'Technology', 39.99, 40, 4.9],
	['Clean TypeScript', 'Linus Byte', 'Technology', 34.5, 20, 4.4],
	['The Very Hungry Robot', 'Lily Moon', 'Kids', 7.99, 50, 4.6],
].map(([title, author, genre, price, stock, rating]) => ({
	id: nextBookId++,
	title,
	author,
	genre,
	priceCents: Math.round(price * 100),
	stock,
	rating,
	description: `"${title}" by ${author}. A ${genre.toLowerCase()} title from the BookNest catalog.`,
}));

const sessions = new Map(); // token -> userId. Log in adds an entry, log out removes it.
const carts = new Map(); // userId -> [{ bookId, quantity }]. One cart per user.
let nextOrderId = 1001;
const orders = [];

// ---------------------------------------------------------------------------------------
// 3. HELPERS
// ---------------------------------------------------------------------------------------
// An error with an HTTP status. Throw it anywhere in a handler; the server turns it into
// a JSON answer like 404 { error: 'Book 99 not found' }.
class HttpError extends Error {
	constructor(status, message) {
		super(message);
		this.status = status;
	}
}

// Writes a JSON response. No body (e.g. 204 No Content) means an empty response.
function send(res, status, body, headers = {}) {
	if (body === undefined) return res.writeHead(status, headers).end();
	res.writeHead(status, { 'Content-Type': 'application/json', ...headers }).end(JSON.stringify(body));
}

function isJsonObject(value) {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Reads the request body (it arrives in chunks) and validates it as a JSON object.
async function readJson(req) {
	const chunks = [];
	for await (const chunk of req) chunks.push(chunk);
	const text = Buffer.concat(chunks).toString('utf8');
	if (!text) return {};
	let body;
	try {
		body = JSON.parse(text);
	} catch {
		throw new HttpError(400, 'Body must be valid JSON');
	}
	if (!isJsonObject(body)) throw new HttpError(400, 'Body must be a JSON object');
	return body;
}

const money = (cents) => Math.round(cents) / 100; // 1499 -> 14.99
// What the API is allowed to show: a user WITHOUT the password, a book with a euro price.
const publicUser = ({ password, ...user }) => user;
const publicBook = ({ priceCents, ...book }) => ({ ...book, price: money(priceCents), inStock: book.stock > 0 });

// Who is calling? Reads "Authorization: Bearer <token>" and looks the token up.
// No token, or a token from a logged-out session -> 401.
function currentUser(req) {
	const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
	const user = users.find((u) => u.id === sessions.get(token));
	if (!user) throw new HttpError(401, 'Authentication required');
	return { user, token };
}

// Logged in (else 401) AND an admin (else 403).
function requireAdmin(req) {
	const { user } = currentUser(req);
	if (user.role !== 'admin') throw new HttpError(403, 'Admin role required');
	return user;
}

function findBook(id) {
	const book = books.find((b) => b.id === Number(id));
	if (!book) throw new HttpError(404, `Book ${id} not found`);
	return book;
}

function isEmail(value) {
	return typeof value === 'string' && /^[^\s@]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(value.trim());
}

// Checks a book body and collects ALL problems into one 400 message.
// partial = true (PATCH) checks only the fields that were sent; POST needs every field.
function validateBook(input, partial = false) {
	const errors = [];
	const has = (key) => input[key] !== undefined;
	if (!partial || has('title')) if (typeof input.title !== 'string' || !input.title.trim()) errors.push('Title is required');
	if (!partial || has('author')) if (typeof input.author !== 'string' || !input.author.trim()) errors.push('Author is required');
	if (!partial || has('genre')) if (!GENRES.includes(input.genre)) errors.push(`Genre must be one of: ${GENRES.join(', ')}`);
	if (!partial || has('price')) if (typeof input.price !== 'number' || !(input.price > 0)) errors.push('Price must be a positive number');
	if (!partial || has('stock')) if (!Number.isInteger(input.stock) || input.stock < 0) errors.push('Stock must be a whole number of 0 or more');
	if (errors.length) throw new HttpError(400, errors.join('; '));
}

// Copies the sent fields onto a book (used by both POST and PATCH).
function applyBookInput(book, input) {
	for (const key of ['title', 'author', 'description']) if (typeof input[key] === 'string') book[key] = input[key].trim();
	if (input.genre !== undefined) book.genre = input.genre;
	if (input.price !== undefined) book.priceCents = Math.round(input.price * 100);
	if (input.stock !== undefined) book.stock = input.stock;
}

// No code -> 0% off. A known code (any letter case) -> its percent. Anything else -> 400.
function promoPercent(code) {
	if (code === undefined || code === null || code === '') return 0;
	const percent = PROMO_CODES[String(code).trim().toUpperCase()];
	if (!percent) throw new HttpError(400, 'Promo code is not valid');
	return percent;
}

// The single source of truth for prices: the cart page, the checkout page and orders all use it.
// Order of the rules: subtotal -> minus discount -> shipping is decided on what is LEFT.
function priceSummary(items, percent = 0) {
	const subtotal = items.reduce((sum, item) => sum + item.priceCents * item.quantity, 0);
	const discount = Math.round((subtotal * percent) / 100);
	const afterDiscount = subtotal - discount;
	const shipping = items.length === 0 || afterDiscount >= FREE_SHIPPING_FROM_CENTS ? 0 : SHIPPING_CENTS;
	return {
		subtotal: money(subtotal),
		discountPercent: percent,
		discount: money(discount),
		shipping: money(shipping),
		total: money(afterDiscount + shipping),
	};
}

// The cart as the API returns it: lines with current book prices, item count and totals.
function cartView(userId, percent = 0) {
	const lines = (carts.get(userId) ?? []).map(({ bookId, quantity }) => {
		const book = findBook(bookId);
		return { bookId, title: book.title, priceCents: book.priceCents, quantity };
	});
	return {
		items: lines.map(({ priceCents, ...line }) => ({ ...line, price: money(priceCents), lineTotal: money(priceCents * line.quantity) })),
		itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
		...priceSummary(lines, percent),
	};
}

// 1 to 10 copies of one book; anything else (0, 11, 1.5, "2") -> 400.
function validateQuantity(quantity) {
	if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY_PER_BOOK) {
		throw new HttpError(400, `Quantity must be a whole number from 1 to ${MAX_QUANTITY_PER_BOOK}`);
	}
}

// Not enough copies is a conflict with the current state of the shop -> 409.
function ensureStock(book, quantity) {
	if (book.stock === 0) throw new HttpError(409, `"${book.title}" is out of stock`);
	if (quantity > book.stock) throw new HttpError(409, `Only ${book.stock} left in stock for "${book.title}"`);
}

function findOwnOrder(req, id) {
	const { user } = currentUser(req);
	const order = orders.find((o) => o.id === Number(id));
	// Other customers' orders are reported as "not found" so their ids do not leak.
	if (!order || (order.userId !== user.id && user.role !== 'admin')) throw new HttpError(404, `Order ${id} not found`);
	return order;
}

// ---------------------------------------------------------------------------------------
// 4. ROUTES: [method, path, handler]. `:name` becomes `params.name`.
//    A handler returns [status, body?, headers?] or throws an HttpError.
// ---------------------------------------------------------------------------------------
const routes = [
	['GET', '/api/health', () => [200, { status: 'ok' }]],

	// ----- Auth -----
	['POST', '/api/auth/register', async ({ req }) => {
		const { name, email, password } = await readJson(req);
		const errors = [];
		if (typeof name !== 'string' || name.trim().length < 2) errors.push('Name must be at least 2 characters');
		if (!isEmail(email)) errors.push('Email is not valid');
		if (typeof password !== 'string' || password.length < 8 || !/\d/.test(password)) {
			errors.push('Password must be at least 8 characters and contain a number');
		}
		if (errors.length) throw new HttpError(400, errors.join('; '));
		if (users.some((u) => u.email.toLowerCase() === email.trim().toLowerCase())) {
			throw new HttpError(409, 'Email is already registered');
		}
		const user = { id: nextUserId++, name: name.trim(), email: email.trim().toLowerCase(), password, role: 'customer' };
		users.push(user);
		return [201, publicUser(user)];
	}],

	['POST', '/api/auth/login', async ({ req }) => {
		const { email, password } = await readJson(req);
		if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
			throw new HttpError(400, 'Email and password are required');
		}
		const user = users.find((u) => u.email === email.trim().toLowerCase() && u.password === password);
		if (!user) throw new HttpError(401, 'Invalid email or password');
		const token = randomUUID();
		sessions.set(token, user.id);
		return [200, { token, user: publicUser(user) }];
	}],

	['POST', '/api/auth/logout', ({ req }) => {
		sessions.delete(currentUser(req).token);
		return [204];
	}],

	['GET', '/api/auth/me', ({ req }) => [200, publicUser(currentUser(req).user)]],

	// ----- Catalog -----
	['GET', '/api/genres', () => [200, GENRES]],

	['GET', '/api/books', ({ query }) => {
		const search = (query.get('search') ?? '').trim().toLowerCase();
		const genre = query.get('genre') ?? '';
		const sort = query.get('sort') ?? 'title';
		const sorters = {
			title: (a, b) => a.title.localeCompare(b.title),
			'price-asc': (a, b) => a.priceCents - b.priceCents,
			'price-desc': (a, b) => b.priceCents - a.priceCents,
			rating: (a, b) => b.rating - a.rating,
		};
		if (!sorters[sort]) throw new HttpError(400, `sort must be one of: ${Object.keys(sorters).join(', ')}`);
		const result = books
			.filter((b) => !search || b.title.toLowerCase().includes(search) || b.author.toLowerCase().includes(search))
			.filter((b) => !genre || b.genre === genre)
			.sort(sorters[sort]);
		return [200, result.map(publicBook)];
	}],

	['GET', '/api/books/:id', ({ params }) => [200, publicBook(findBook(params.id))]],

	['POST', '/api/books', async ({ req }) => {
		requireAdmin(req);
		const input = await readJson(req);
		validateBook(input);
		const book = { id: nextBookId++, rating: 0, description: '' };
		applyBookInput(book, input);
		books.push(book);
		return [201, publicBook(book), { Location: `/api/books/${book.id}` }];
	}],

	['PATCH', '/api/books/:id', async ({ req, params }) => {
		requireAdmin(req);
		const book = findBook(params.id);
		const input = await readJson(req);
		validateBook(input, true);
		applyBookInput(book, input);
		return [200, publicBook(book)];
	}],

	['DELETE', '/api/books/:id', ({ req, params }) => {
		requireAdmin(req);
		const book = findBook(params.id);
		books.splice(books.indexOf(book), 1);
		for (const items of carts.values()) {
			const index = items.findIndex((i) => i.bookId === book.id);
			if (index >= 0) items.splice(index, 1);
		}
		return [204];
	}],

	// ----- Promo codes -----
	['GET', '/api/promo/:code', ({ params }) => {
		const percent = PROMO_CODES[params.code.toUpperCase()];
		if (!percent) throw new HttpError(404, 'Promo code is not valid');
		return [200, { code: params.code.toUpperCase(), percent }];
	}],

	// ----- Cart (one per user) -----
	['GET', '/api/cart', ({ req, query }) => {
		const { user } = currentUser(req);
		return [200, cartView(user.id, promoPercent(query.get('promo')))];
	}],

	['POST', '/api/cart/items', async ({ req }) => {
		const { user } = currentUser(req);
		const { bookId, quantity = 1 } = await readJson(req);
		validateQuantity(quantity);
		const book = findBook(bookId);
		const items = carts.get(user.id) ?? [];
		const existing = items.find((i) => i.bookId === book.id);
		const newQuantity = (existing?.quantity ?? 0) + quantity;
		validateQuantity(newQuantity);
		ensureStock(book, newQuantity);
		if (existing) existing.quantity = newQuantity;
		else items.push({ bookId: book.id, quantity });
		carts.set(user.id, items);
		return [201, cartView(user.id)];
	}],

	['PATCH', '/api/cart/items/:bookId', async ({ req, params }) => {
		const { user } = currentUser(req);
		const { quantity } = await readJson(req);
		const item = (carts.get(user.id) ?? []).find((i) => i.bookId === Number(params.bookId));
		if (!item) throw new HttpError(404, `Book ${params.bookId} is not in the cart`);
		validateQuantity(quantity);
		ensureStock(findBook(item.bookId), quantity);
		item.quantity = quantity;
		return [200, cartView(user.id)];
	}],

	['DELETE', '/api/cart/items/:bookId', ({ req, params }) => {
		const { user } = currentUser(req);
		const items = carts.get(user.id) ?? [];
		const index = items.findIndex((i) => i.bookId === Number(params.bookId));
		if (index < 0) throw new HttpError(404, `Book ${params.bookId} is not in the cart`);
		items.splice(index, 1);
		return [200, cartView(user.id)];
	}],

	// ----- Orders -----
	['POST', '/api/orders', async ({ req }) => {
		const { user } = currentUser(req);
		const { shipping = {}, promoCode } = await readJson(req);
		const items = carts.get(user.id) ?? [];
		if (items.length === 0) throw new HttpError(400, 'Your cart is empty');
		if (!isJsonObject(shipping)) throw new HttpError(400, 'Shipping details must be a JSON object');

		const errors = [];
		if (typeof shipping.fullName !== 'string' || !shipping.fullName.trim()) errors.push('Full name is required');
		if (typeof shipping.address !== 'string' || !shipping.address.trim()) errors.push('Address is required');
		if (typeof shipping.city !== 'string' || !shipping.city.trim()) errors.push('City is required');
		if (typeof shipping.postcode !== 'string' || !/^\d{4}$/.test(shipping.postcode.trim())) {
			errors.push('Postcode must be exactly 4 digits');
		}
		if (errors.length) throw new HttpError(400, errors.join('; '));
		const percent = promoPercent(promoCode);

		// Re-check stock at checkout: another customer may have bought the last copies.
		for (const item of items) ensureStock(findBook(item.bookId), item.quantity);

		const lines = items.map(({ bookId, quantity }) => {
			const book = findBook(bookId);
			book.stock -= quantity;
			return { bookId, title: book.title, priceCents: book.priceCents, quantity };
		});
		const order = {
			id: nextOrderId++,
			userId: user.id,
			status: 'placed',
			createdAt: new Date().toISOString(),
			// Not "shipping": that name is the shipping PRICE from priceSummary() below.
			shippingAddress: {
				fullName: shipping.fullName.trim(),
				address: shipping.address.trim(),
				city: shipping.city.trim(),
				postcode: shipping.postcode.trim(),
			},
			promoCode: percent ? String(promoCode).trim().toUpperCase() : null,
			items: lines.map(({ priceCents, ...line }) => ({ ...line, price: money(priceCents), lineTotal: money(priceCents * line.quantity) })),
			...priceSummary(lines, percent),
		};
		orders.push(order);
		carts.set(user.id, []);
		return [201, order, { Location: `/api/orders/${order.id}` }];
	}],

	['GET', '/api/orders', ({ req }) => {
		const { user } = currentUser(req);
		return [200, orders.filter((o) => o.userId === user.id).sort((a, b) => b.id - a.id)];
	}],

	['GET', '/api/orders/:id', ({ req, params }) => [200, findOwnOrder(req, params.id)]],

	['POST', '/api/orders/:id/cancel', ({ req, params }) => {
		const order = findOwnOrder(req, params.id);
		if (order.status !== 'placed') throw new HttpError(409, `Order ${order.id} is already ${order.status}`);
		order.status = 'cancelled';
		for (const item of order.items) {
			const book = books.find((b) => b.id === item.bookId);
			if (book) book.stock += item.quantity;
		}
		return [200, order];
	}],
];

// Finds the route for a request. '/api/books/:id' becomes the regular expression
// ^/api/books/([^/]+)$, so '/api/books/7' matches and gives params = { id: '7' }.
function matchRoute(method, pathname) {
	for (const [m, pattern, handler] of routes) {
		if (m !== method) continue;
		const names = [];
		const re = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, name) => (names.push(name), '([^/]+)'))}$`);
		const match = pathname.match(re);
		if (match) return { handler, params: Object.fromEntries(names.map((n, i) => [n, decodeURIComponent(match[i + 1])])) };
	}
	return undefined;
}

// ---------------------------------------------------------------------------------------
// 5. STATIC UI FILES
// ---------------------------------------------------------------------------------------
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

async function serveStatic(res, pathname) {
	let file = pathname === '/' ? 'index.html' : pathname.slice(1);
	// /books/7 and /orders/1001 are pages that read the id from the URL.
	if (/^\/books\/\d+$/.test(pathname)) file = 'book.html';
	else if (/^\/orders\/\d+$/.test(pathname)) file = 'order.html';
	// Clean URLs: /cart serves cart.html.
	else if (!extname(file)) file += '.html';
	if (file.includes('..') || !TYPES[extname(file)]) return false;
	try {
		const content = await readFile(join(PUBLIC_DIR, file));
		res.writeHead(200, { 'Content-Type': TYPES[extname(file)] }).end(content);
		return true;
	} catch {
		return false;
	}
}

// ---------------------------------------------------------------------------------------
// 6. SERVER: try an API route first, then a static file, otherwise answer 404.
// ---------------------------------------------------------------------------------------
const server = createServer(async (req, res) => {
	const url = new URL(req.url, `http://${req.headers.host}`);
	try {
		const route = matchRoute(req.method, url.pathname);
		if (route) {
			const [status, body, headers] = await route.handler({ req, params: route.params, query: url.searchParams });
			return send(res, status, body, headers);
		}
		if (req.method === 'GET' && (await serveStatic(res, url.pathname))) return;
		throw new HttpError(404, `No route for ${req.method} ${url.pathname}`);
	} catch (error) {
		if (error instanceof HttpError) return send(res, error.status, { error: error.message });
		console.error(error);
		send(res, 500, { error: 'Internal server error' });
	}
});

server.listen(PORT, () => console.log(`BookNest is running on http://localhost:${PORT}`));
