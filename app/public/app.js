// DEVELOPMENT: Shared browser code for every BookNest page: API calls, session, header, formatting.
//
// The session token is kept in localStorage under "booknest.token" (so Playwright's
// storageState can save and restore a logged-in session).

const TOKEN_KEY = 'booknest.token';
const USER_KEY = 'booknest.user';

// The logged-in user lives in the browser's localStorage. Getters read it fresh every time.
export const session = {
	get token() {
		return localStorage.getItem(TOKEN_KEY);
	},
	get user() {
		const raw = localStorage.getItem(USER_KEY);
		return raw ? JSON.parse(raw) : null;
	},
	save(token, user) {
		localStorage.setItem(TOKEN_KEY, token);
		localStorage.setItem(USER_KEY, JSON.stringify(user));
	},
	clear() {
		localStorage.removeItem(TOKEN_KEY);
		localStorage.removeItem(USER_KEY);
	},
};

export class ApiError extends Error {
	constructor(status, message) {
		super(message);
		this.status = status;
	}
}

// Every page talks to the server through this one function:
// it adds the token, sends JSON, and throws an ApiError with the server's message on 4xx/5xx.
export async function api(method, path, body) {
	const headers = { 'Content-Type': 'application/json' };
	if (session.token) headers.Authorization = `Bearer ${session.token}`;
	const response = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
	const data = response.status === 204 ? null : await response.json();
	if (response.status === 401 && session.token) session.clear(); // expired or logged-out token
	if (!response.ok) throw new ApiError(response.status, data?.error ?? `Request failed (${response.status})`);
	return data;
}

export const formatPrice = (value) => `€${Number(value).toFixed(2)}`;

export function escapeHtml(value) {
	return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// Shows a success or error message in the page's <p role="status" id="message"> element.
export function showMessage(text, type = 'success') {
	const message = document.getElementById('message');
	message.textContent = text;
	message.className = `message ${type}`;
	message.hidden = false;
}

// Pages that need a logged-in user call this first. Guests are sent to the login page
// and come back afterwards via ?returnTo=.
export function requireLogin() {
	if (session.token) return true;
	location.href = `/login?returnTo=${encodeURIComponent(location.pathname + location.search)}`;
	return false;
}

export async function refreshCartBadge() {
	const badge = document.getElementById('cart-count');
	if (!badge) return;
	if (!session.token) return (badge.textContent = '0');
	try {
		badge.textContent = String((await api('GET', '/api/cart')).itemCount);
	} catch {
		badge.textContent = '0';
	}
}

// Builds the same header on every page: links, cart badge, "Hello, <name>" and Log out.
function renderHeader() {
	const header = document.createElement('header');
	const user = session.user;
	header.innerHTML = `
		<a class="brand" href="/">📚 BookNest</a>
		<nav aria-label="Main">
			<a href="/">Catalog</a>
			${user ? '<a href="/orders">My orders</a>' : ''}
			${user?.role === 'admin' ? '<a href="/admin">Admin</a>' : ''}
			<a href="/cart" aria-label="Cart">🛒 Cart (<span id="cart-count" data-testid="cart-count">0</span>)</a>
		</nav>
		<div class="account">
			${user
				? `<span data-testid="current-user">Hello, ${escapeHtml(user.name)}</span> <button type="button" id="logout">Log out</button>`
				: '<a href="/login">Log in</a> <a href="/register">Register</a>'}
		</div>`;
	document.body.prepend(header);
	header.querySelector('#logout')?.addEventListener('click', async () => {
		try {
			await api('POST', '/api/auth/logout');
		} finally {
			session.clear();
			location.href = '/login?loggedOut=1';
		}
	});
	refreshCartBadge();
}

renderHeader();
