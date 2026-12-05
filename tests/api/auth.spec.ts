// Accounts through the API: business cases A2-A5 and G1/G3 for /api/auth/*.
import { BookNestApi } from '../../api/BookNestApi';
import type { LoginResponse, User } from '../../api/models';
import { expect, test } from '../../fixtures';
import { expectApiError, expectJson, expectNoContent } from '../../helpers/api-assertions';
import { AUTH_ERRORS } from '../../test-data/access-control-cases';
import { buildCustomer, uniqueId } from '../../test-data/factories';
import {
	REGISTRATION_ERRORS,
	invalidRegistrationCases,
	registrationBoundaryCases,
} from '../../test-data/registration-cases';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

test.describe('Auth API', () => {
	test('G1 @smoke register returns 201 with the public user and login returns a token', async ({ guestApi }) => {
		const input = buildCustomer();

		const user = await expectJson<User>(await guestApi.auth.register(input), 201);
		expect(user).toEqual({ id: expect.any(Number), name: input.name, email: input.email, role: 'customer' });

		const login = await expectJson<LoginResponse>(
			await guestApi.auth.login({ email: input.email, password: input.password }),
			200,
		);
		expect(login.token).toMatch(UUID);
		expect(login.user).toEqual(user);
	});

	test('G1 /api/auth/me returns the logged-in user', async ({ customer }) => {
		const me = await expectJson<User>(await customer.api.auth.me(), 200);
		expect(me).toEqual(customer.user);
	});

	test.describe('A2 / G3 registration validation', () => {
		for (const { name, input, expectedError } of [...invalidRegistrationCases, ...registrationBoundaryCases]) {
			test(`A2 rejects ${name} with "${expectedError}"`, async ({ guestApi }) => {
				const response = await guestApi.auth.register(buildCustomer(input));
				await expectApiError(response, 400, expectedError);
			});
		}

		test('A2 @edge reports every broken rule at once, joined with "; "', async ({ guestApi }) => {
			const response = await guestApi.auth.register({ name: 'A', email: 'not-an-email', password: 'short' });
			await expectApiError(
				response,
				400,
				[REGISTRATION_ERRORS.name, REGISTRATION_ERRORS.email, REGISTRATION_ERRORS.password].join('; '),
			);
		});

		test('A2 @edge accepts the smallest valid values: 2-character name, 8-character password with a number', async ({
			guestApi,
		}) => {
			const input = buildCustomer({ name: 'Al', password: 'Abcdefg1' });
			const user = await expectJson<User>(await guestApi.auth.register(input), 201);
			expect(user.name).toBe('Al');
		});

		test('A2 @edge trims the name and stores the email in lower case', async ({ guestApi }) => {
			const id = uniqueId();
			const input = buildCustomer({ name: '  Maria Edge  ', email: `  QA.Upper.${id}@BookNest.TEST ` });
			const user = await expectJson<User>(await guestApi.auth.register(input), 201);
			expect(user.name).toBe('Maria Edge');
			expect(user.email).toBe(`qa.upper.${id}@booknest.test`);
		});
	});

	test.describe('A3 duplicate email', () => {
		test('A3 rejects an email that is already registered with 409', async ({ guestApi, customer }) => {
			const response = await guestApi.auth.register(buildCustomer({ email: customer.user.email }));
			await expectApiError(response, 409, 'Email is already registered');
		});

		test('A3 @edge rejects the same email in a different letter case', async ({ guestApi, customer }) => {
			const response = await guestApi.auth.register(buildCustomer({ email: customer.user.email.toUpperCase() }));
			await expectApiError(response, 409, 'Email is already registered');
		});
	});

	test.describe('A4 login', () => {
		test('A4 rejects a wrong password with 401 and no token', async ({ guestApi, customer }) => {
			const response = await guestApi.auth.login({ email: customer.user.email, password: 'Wrong-password-1' });
			await expectApiError(response, 401, 'Invalid email or password');
		});

		test('A4 @security answers an unknown email exactly like a wrong password (no account enumeration)', async ({
			guestApi,
		}) => {
			const response = await guestApi.auth.login({ email: `nobody.${uniqueId()}@booknest.test`, password: 'Whatever1' });
			await expectApiError(response, 401, 'Invalid email or password');
		});

		test('A4 @edge requires both email and password', async ({ guestApi, customer }) => {
			await expectApiError(
				await guestApi.auth.login({ email: customer.user.email, password: '' }),
				400,
				'Email and password are required',
			);
			await expectApiError(
				await guestApi.auth.login({ email: '', password: customer.credentials.password }),
				400,
				'Email and password are required',
			);
		});

		test('A4 @edge logs in with the email in another letter case and surrounding spaces', async ({ guestApi, customer }) => {
			const response = await guestApi.auth.login({
				email: `  ${customer.user.email.toUpperCase()}  `,
				password: customer.credentials.password,
			});
			const body = await expectJson<LoginResponse>(response, 200);
			expect(body.user.id).toBe(customer.user.id);
		});

		test('A4 @edge the password is case sensitive', async ({ guestApi, customer }) => {
			const response = await guestApi.auth.login({
				email: customer.user.email,
				password: customer.credentials.password.toUpperCase(),
			});
			await expectApiError(response, 401, 'Invalid email or password');
		});
	});

	test.describe('A5 logout', () => {
		test('A5 @smoke logout returns 204 and the old token stops working everywhere', async ({ customer }) => {
			await expectNoContent(await customer.api.auth.logout());

			await expectApiError(await customer.api.auth.me(), 401, AUTH_ERRORS.unauthenticated);
			await expectApiError(await customer.api.cart.getCart(), 401, AUTH_ERRORS.unauthenticated);
			await expectApiError(await customer.api.orders.list(), 401, AUTH_ERRORS.unauthenticated);
		});

		test('A5 @edge a second logout with the same token is rejected with 401', async ({ customer }) => {
			await expectNoContent(await customer.api.auth.logout());
			await expectApiError(await customer.api.auth.logout(), 401, AUTH_ERRORS.unauthenticated);
		});

		test('A5 @edge logging out one session keeps the other sessions of the same user', async ({ request, customer }) => {
			const second = await expectJson<LoginResponse>(await customer.api.auth.login(customer.credentials), 200);
			const secondApi = new BookNestApi(request, second.token);

			await expectNoContent(await customer.api.auth.logout());

			const me = await expectJson<User>(await secondApi.auth.me(), 200);
			expect(me.id).toBe(customer.user.id);
			await expectNoContent(await secondApi.auth.logout());
		});
	});
});
