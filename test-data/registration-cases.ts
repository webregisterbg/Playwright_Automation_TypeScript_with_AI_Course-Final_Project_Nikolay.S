// Data-driven registration validation (business cases A2 / G3).
// Messages come from POST /api/auth/register in app/server.mjs; the register page shows them as-is.
import type { RegisterInput } from '../api/models';

export const REGISTRATION_ERRORS = {
	name: 'Name must be at least 2 characters',
	email: 'Email is not valid',
	password: 'Password must be at least 8 characters and contain a number',
} as const;

export interface InvalidRegistrationCase {
	/** Readable case name used in the test title. */
	name: string;
	/** Fields that override a valid unique customer. */
	input: Partial<RegisterInput>;
	expectedError: string;
}

/** One rule broken per case: the UI must explain exactly which rule. */
export const invalidRegistrationCases: InvalidRegistrationCase[] = [
	{ name: 'name shorter than 2 characters', input: { name: 'A' }, expectedError: REGISTRATION_ERRORS.name },
	{ name: 'email without a domain', input: { email: 'maria.at.example' }, expectedError: REGISTRATION_ERRORS.email },
	{ name: 'password without a number', input: { password: 'NoNumbersHere' }, expectedError: REGISTRATION_ERRORS.password },
];

/** Boundary values around each rule (edge cases, checked through the API). */
export const registrationBoundaryCases: InvalidRegistrationCase[] = [
	{ name: 'name of 1 character after trimming spaces', input: { name: '  a  ' }, expectedError: REGISTRATION_ERRORS.name },
	{ name: 'password of 7 characters with a number', input: { password: 'Abcde1!' }, expectedError: REGISTRATION_ERRORS.password },
	{ name: 'password of 8 characters without a number', input: { password: 'Abcdefg!' }, expectedError: REGISTRATION_ERRORS.password },
	{ name: 'email with a space inside', input: { email: 'maria ivanova@example.com' }, expectedError: REGISTRATION_ERRORS.email },
];
