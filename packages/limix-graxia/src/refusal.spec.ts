import { describe, expect, test } from 'bun:test';
import { LimixRefusal } from '@softistx/limix';
import { refusalError } from './refusal';

const forbidden = new LimixRefusal('auth.errors.forbidden', 403);

describe('refusalError', () => {
	test('the message is the code, the status rides in extensions', () => {
		const error = refusalError(forbidden);
		expect(error.message).toBe('auth.errors.forbidden');
		expect(error.extensions).toEqual({
			code: 'auth.errors.forbidden',
			status: 403,
		});
	});

	test('a root field asks for its HTTP status, a nested one does not', () => {
		const at = { type: 'Query', field: 'me' };
		expect(
			refusalError(forbidden, { at: { ...at, root: true } }).extensions,
		).toEqual({
			code: 'auth.errors.forbidden',
			status: 403,
			http: { status: 403 },
		});
		expect(
			refusalError(forbidden, { at: { ...at, root: false } }).extensions[
				'http'
			],
		).toBeUndefined();
	});

	test('statusExtension: false drops extensions.status and keeps code, params and http.status', () => {
		const down = new LimixRefusal('limix.errors.unavailable', 503, {
			reason: 'no-policy',
		});
		const { extensions } = refusalError(down, {
			at: { type: 'Query', field: 'me', root: true },
			statusExtension: false,
		});
		expect(extensions).toEqual({
			code: 'limix.errors.unavailable',
			params: { reason: 'no-policy' },
			http: { status: 503, headers: { 'retry-after': '5' } },
		});
		expect(
			refusalError(forbidden, {
				at: { type: 'Query', field: 'me', root: true },
				statusExtension: false,
			}).extensions,
		).toEqual({ code: 'auth.errors.forbidden', http: { status: 403 } });
		expect(
			refusalError(forbidden, {
				at: { type: 'Note', field: 'body', root: false },
				statusExtension: false,
			}).extensions,
		).toEqual({ code: 'auth.errors.forbidden' });
	});

	test('statusExtension: false keeps the mapped status in http.status', () => {
		const { extensions } = refusalError(forbidden, {
			at: { type: 'Query', field: 'me', root: true },
			statusExtension: false,
			mapRefusal: () => ({ status: 418 }),
			ctx: {},
		});
		expect(extensions).toEqual({
			code: 'auth.errors.forbidden',
			http: { status: 418 },
		});
	});

	test('statusExtension: true or left out keeps extensions.status', () => {
		expect(
			refusalError(forbidden, { statusExtension: true }).extensions['status'],
		).toBe(403);
	});

	test('an explicit top-level flag decides the HTTP status over the root flag', () => {
		const at = { type: 'Query', field: 'me', root: true };
		expect(
			refusalError(forbidden, { at, topLevel: false }).extensions['http'],
		).toBeUndefined();
		expect(
			refusalError(forbidden, {
				at: { ...at, root: false },
				topLevel: true,
			}).extensions['http'],
		).toEqual({ status: 403 });
	});

	test('a 503 carries retry-after and its params', () => {
		const down = new LimixRefusal('limix.errors.unavailable', 503, {
			reason: 'no-policy',
		});
		const { extensions } = refusalError(down, {
			at: { type: 'Query', field: 'me', root: true },
		});
		expect(extensions['params']).toEqual({ reason: 'no-policy' });
		expect(extensions['http']).toEqual({
			status: 503,
			headers: { 'retry-after': '5' },
		});
	});

	test('mapRefusal replaces code, message and status, and sees where', () => {
		const seen: unknown[] = [];
		const error = refusalError(forbidden, {
			mapRefusal: (refusal, at) => {
				seen.push(refusal.code, at);
				return { code: 'mine', status: 404 };
			},
			ctx: {},
			at: { type: 'Query', field: 'me', root: true },
		});
		expect(error.message).toBe('mine');
		expect(error.extensions).toMatchObject({
			code: 'mine',
			status: 404,
			http: { status: 404 },
		});
		expect(seen[1]).toEqual({ type: 'Query', field: 'me', root: true });
		expect(
			refusalError(forbidden, {
				mapRefusal: () => ({ message: 'words' }),
				ctx: {},
			}).message,
		).toBe('words');
		expect(
			refusalError(forbidden, { mapRefusal: () => undefined, ctx: {} }).message,
		).toBe('auth.errors.forbidden');
	});

	test('mapRefusal gets the context as its third argument', () => {
		const ctx = { tenant: 'acme' };
		const seen: unknown[] = [];
		refusalError(forbidden, {
			mapRefusal: (_refusal, _at, given) => {
				seen.push(given);
				return undefined;
			},
			ctx,
		});
		expect(seen).toEqual([ctx]);
		expect(seen[0]).toBe(ctx);
	});

	test('ctx is typed: required beside a mapRefusal, and the hook reads it inline', () => {
		const wording = (lang: string) =>
			refusalError(forbidden, {
				mapRefusal: (_refusal, _at, ctx) => ({ code: `${ctx.lang}.refused` }),
				ctx: { lang },
			}).message;
		expect(wording('fr')).toBe('fr.refused');
		// @ts-expect-error a mapRefusal needs the context it gets
		refusalError(forbidden, { mapRefusal: () => undefined });
		refusalError(forbidden, {
			// @ts-expect-error the context must be the hook's own type
			mapRefusal: (_refusal, _at, ctx: { lang: string }) => ({
				code: ctx.lang,
			}),
			// @ts-expect-error a number is no context
			ctx: 42,
		});
		refusalError(forbidden, {
			mapRefusal: (_refusal, _at, ctx: { lang: string }) => ({
				code: ctx.lang,
			}),
			// @ts-expect-error the context lacks `lang`
			ctx: { tenant: 'acme' },
		});
	});

	test('options may forward undefined fields', () => {
		const maybe = (flag: boolean | undefined) =>
			refusalError(forbidden, { topLevel: flag, mapRefusal: undefined });
		expect(maybe(undefined).extensions['http']).toBeUndefined();
		expect(maybe(true).extensions['http']).toEqual({ status: 403 });
	});

	test('mapRefusal params: null drops the refusal params, an object replaces them', () => {
		const condition = new LimixRefusal('auth.errors.forbidden', 403, {
			condition: 'isOwner',
		});
		expect(
			refusalError(condition, { mapRefusal: () => ({ params: null }), ctx: {} })
				.extensions,
		).toEqual({ code: 'auth.errors.forbidden', status: 403 });
		expect(
			refusalError(condition, { mapRefusal: () => ({ params: {} }), ctx: {} })
				.extensions['params'],
		).toEqual({});
		expect(
			refusalError(condition, {
				mapRefusal: () => ({ params: { reason: 'mine' } }),
				ctx: {},
			}).extensions['params'],
		).toEqual({ reason: 'mine' });
		expect(
			refusalError(condition, { mapRefusal: () => ({ code: 'x' }), ctx: {} })
				.extensions['params'],
		).toEqual({ condition: 'isOwner' });
	});

	test('a mapped status outside 400 to 599 throws a TypeError naming mapRefusal', () => {
		for (const status of [200, 399, 600, 403.5, Number.NaN]) {
			expect(() =>
				refusalError(forbidden, { mapRefusal: () => ({ status }), ctx: {} }),
			).toThrow(/mapRefusal.*400 to 599/);
		}
		expect(
			refusalError(forbidden, { mapRefusal: () => ({ status: 599 }), ctx: {} })
				.extensions['status'],
		).toBe(599);
	});
});
