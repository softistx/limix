import { describe, expect, test } from 'bun:test';
import { compilePolicy, definePolicy } from '@softistx/limix';
import { call, guardedApp } from './app.fixtures';

describe('limixGuard, a refusal code per condition', () => {
	const gated = compilePolicy(
		definePolicy({
			limix: 1,
			global: { unmatched: 'deny' },
			rest: {
				'/open': { GET: { public: true } },
				'/me': { GET: { authenticated: true, when: ['emailProved'] } },
			},
		}),
		{
			conditions: {
				emailProved: {
					check: ({ claims }) => claims['emailVerified'] === true,
					code: 'auth.errors.email-unverified',
				},
			},
		},
	);

	test('the body carries the condition code and its name, status 403', async () => {
		const res = await call(guardedApp({ policy: gated }), '/me', {
			who: 'reader',
		});
		expect(res.status).toBe(403);
		expect(await res.json()).toEqual({
			code: 'auth.errors.email-unverified',
			params: { condition: 'emailProved' },
		});
	});

	test('mapRefusal sees params.condition', async () => {
		const seen: unknown[] = [];
		const app = guardedApp({
			policy: gated,
			mapRefusal: (refusal) => {
				seen.push(refusal.params['condition']);
				return undefined;
			},
		});
		const res = await call(app, '/me', { who: 'reader' });
		expect(res.status).toBe(403);
		expect(seen).toEqual(['emailProved']);
	});

	test('an anonymous caller is still 401: a code never changes the decision', async () => {
		const res = await call(guardedApp({ policy: gated }), '/me');
		expect(res.status).toBe(401);
		expect(await res.json()).toEqual({ code: 'auth.errors.unauthenticated' });
	});
});
