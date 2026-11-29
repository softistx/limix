import { describe, expect, test } from 'bun:test';
import { claimsOfPrincipal, principalClaims } from './principal';

describe('claimsOfPrincipal', () => {
	test('maps sub, scopes, roles, tenant and clientId', () => {
		expect(
			claimsOfPrincipal({
				sub: 'u1',
				tenant: 'acme',
				scopes: ['read', 'write'],
				roles: ['admin'],
				clientId: 'web',
			}),
		).toEqual({
			authenticated: true,
			subject: { type: 'user', id: 'u1' },
			scope: 'read write',
			roles: ['admin'],
			tenant: 'acme',
			clientId: 'web',
		});
	});

	test('leaves absent optional fields off and joins no scopes to an empty scope', () => {
		const claims = claimsOfPrincipal({ sub: 'u1', scopes: [] });
		expect(claims).toEqual({
			authenticated: true,
			subject: { type: 'user', id: 'u1' },
			scope: '',
		});
		expect('roles' in claims).toBe(false);
	});

	test('subjectType names the relation subject', () => {
		expect(
			claimsOfPrincipal({ sub: 'c1', scopes: [] }, { subjectType: 'service' })
				.subject,
		).toEqual({ type: 'service', id: 'c1' });
	});

	test('refuses a malformed principal', () => {
		expect(() => claimsOfPrincipal(null as never)).toThrow(
			/pass the principal/,
		);
		expect(() => claimsOfPrincipal({ sub: '', scopes: [] })).toThrow(/`sub`/);
		expect(() =>
			claimsOfPrincipal({ sub: 'u', scopes: 'read' as never }),
		).toThrow(/`scopes`/);
		expect(() => claimsOfPrincipal({ sub: 'u', scopes: ['a b'] })).toThrow(
			/no whitespace/,
		);
		expect(() => claimsOfPrincipal({ sub: 'u', scopes: [''] })).toThrow(
			/non-empty/,
		);
		expect(() =>
			claimsOfPrincipal({ sub: 'u', scopes: [], roles: 'admin' as never }),
		).toThrow(/`roles`/);
	});
});

describe('principalClaims', () => {
	const read = (ctx: { who?: string }) =>
		ctx.who === undefined ? undefined : { sub: ctx.who, scopes: ['read'] };

	test('no principal is anonymous', async () => {
		expect(await principalClaims(read)({})).toEqual({ authenticated: false });
	});

	test('a principal is mapped, an async reader too', async () => {
		const claims = principalClaims(async (ctx: { who?: string }) => read(ctx));
		expect(await claims({ who: 'u1' })).toMatchObject({
			authenticated: true,
			subject: { id: 'u1' },
			scope: 'read',
		});
	});

	test('the default reader types the context: a ctx without `principal`, or with a string one, is refused', () => {
		const claims = principalClaims();
		// Type-level only: never called.
		const _typeOnly = () => {
			// @ts-expect-error a context with no `principal` key
			void claims({ who: 'u1' });
			// @ts-expect-error `principal` must be a Principal
			void claims({ principal: 'u1' });
		};
		expect(typeof _typeOnly).toBe('function');
	});
});
