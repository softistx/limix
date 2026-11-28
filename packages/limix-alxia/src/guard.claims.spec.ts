import { describe, expect, test } from 'bun:test';
import { LimixRefusal } from '@softistx/limix';
import { call, guardedApp, whoOf } from './app.fixtures';

describe('limixGuard, claims', () => {
	test('claims is read once per request that reaches a route, with the context', async () => {
		let reads = 0;
		const app = guardedApp({
			claims: (ctx) => {
				reads++;
				expect(ctx.request).toBeInstanceOf(Request);
				return { authenticated: true };
			},
		});
		await call(app, '/me');
		await call(app, '/me');
		expect(reads).toBe(2);
	});

	test('a refusal-shaped error thrown by claims is answered with its own code', async () => {
		const app = guardedApp({
			claims: () => {
				throw Object.assign(new Error('no tenant'), {
					code: 'tenancy.errors.no-tenant',
					status: 404,
					params: { host: 'x' },
				});
			},
		});
		const res = await call(app, '/me');
		expect(res.status).toBe(404);
		expect(await res.json()).toEqual({
			code: 'tenancy.errors.no-tenant',
			params: { host: 'x' },
		});
	});

	test('any other error from claims is a 500, never an allow', async () => {
		const app = guardedApp({
			claims: () => {
				throw new Error('db down');
			},
		});
		expect((await call(app, '/me')).status).toBe(500);
	});

	test('claims that are not an object are a 500', async () => {
		const app = guardedApp({ claims: () => null as never });
		expect((await call(app, '/me')).status).toBe(500);
	});

	test('a public route never reads the claims, whatever they would throw', async () => {
		let reads = 0;
		const tenancy = Object.assign(new Error('unknown'), {
			code: 'tenancy.errors.unknown-tenant',
			status: 404,
		});
		for (const failure of [new Error('db down'), tenancy]) {
			const app = guardedApp({
				claims: () => {
					reads++;
					throw failure;
				},
			});
			expect((await call(app, '/open')).status).toBe(200);
		}
		expect(reads).toBe(0);
	});

	test('a route that needs the caller reads the claims once per request', async () => {
		let reads = 0;
		const app = guardedApp({
			claims: (ctx) => {
				reads++;
				return whoOf(ctx);
			},
		});
		expect((await call(app, '/me', { who: 'reader' })).status).toBe(200);
		expect(reads).toBe(1);
		expect((await call(app, '/me')).status).toBe(401);
		expect(reads).toBe(2);
	});
});

describe('limixGuard, mapRefusal', () => {
	test('rewords the answer and sees the context', async () => {
		const app = guardedApp({
			mapRefusal: (refusal, ctx) => ({
				code: `app.${refusal.code}`,
				status: refusal.status === 401 ? 403 : 404,
				detail: ctx.request.method,
			}),
		});
		const res = await call(app, '/me');
		expect(res.status).toBe(403);
		expect(await res.json()).toEqual({
			code: 'app.auth.errors.unauthenticated',
			message: 'GET',
		});
	});

	test('can answer with a Response, and sees a limix refusal as the plain shape', async () => {
		const seen: unknown[] = [];
		const app = guardedApp({
			mapRefusal: (refusal) => {
				seen.push(refusal instanceof LimixRefusal, refusal.params);
				return new Response('gone', { status: 410 });
			},
		});
		const res = await call(app, '/me');
		expect([res.status, await res.text()]).toEqual([410, 'gone']);
		expect(seen).toEqual([true, {}]);
	});
});
