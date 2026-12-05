// Data-driven access control for the admin-only book endpoints (business cases F5 / G2).
// The server checks "who are you" (401) before "are you an admin" (403), see requireAdmin().

export const AUTH_ERRORS = {
	unauthenticated: 'Authentication required',
	notAdmin: 'Admin role required',
} as const;

export type AdminBookAction = 'create' | 'update' | 'delete';

export const adminBookActions: { action: AdminBookAction; description: string }[] = [
	{ action: 'create', description: 'POST /api/books' },
	{ action: 'update', description: 'PATCH /api/books/:id' },
	{ action: 'delete', description: 'DELETE /api/books/:id' },
];
