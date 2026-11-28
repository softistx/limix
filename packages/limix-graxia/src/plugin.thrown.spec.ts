import { describe, expect, test } from 'bun:test';
import { createGraxia } from '@softistx/graxia';
import { LimixRefusal } from '@softistx/limix';
import { guardSchema } from './guard';
import type { LimixGraxiaOptions } from './options';
import { limixGraxia } from './plugin';
import { claimsOfRequest, post, server } from './plugin.fixtures';
import { fixtureSchema, policy } from './schema.fixtures';

describe('limixGraxia(), refusals a resolver threw', () => {
	test('a refusal a resolver threw is remapped to the same error', async () => {
		const schema = fixtureSchema();
		const field = schema.getQueryType()?.getFields()['free'];
		if (field) {
			field.resolve = (() => {
				throw new LimixRefusal('auth.errors.forbidden', 403);
			}) as never;
		}
		const options = { policy, claims: claimsOfRequest };
		const graxia = createGraxia({
			schema: guardSchema(schema, options),
			plugins: [limixGraxia(options)],
			context: ({ request }: { request: Request }) => ({ request }),
			onUnexpected: false,
		});
		const response = await post(graxia, '{ free }');
		expect(response.status).toBe(403);
		const body = (await response.json()) as {
			errors: { extensions: Record<string, unknown> }[];
		};
		expect(body.errors[0]?.extensions).toEqual({
			code: 'auth.errors.forbidden',
			status: 403,
		});
	});

	test('statusExtension: false also drops extensions.status of a refusal a resolver threw, and keeps the HTTP status', async () => {
		const schema = fixtureSchema();
		const field = schema.getQueryType()?.getFields()['free'];
		if (field) {
			field.resolve = (() => {
				throw new LimixRefusal('auth.errors.forbidden', 403);
			}) as never;
		}
		const options = {
			policy,
			claims: claimsOfRequest,
			statusExtension: false,
		};
		const graxia = createGraxia({
			schema: guardSchema(schema, options),
			plugins: [limixGraxia(options)],
			context: ({ request }: { request: Request }) => ({ request }),
			onUnexpected: false,
		});
		const response = await post(graxia, '{ free }');
		expect(response.status).toBe(403);
		const body = (await response.json()) as {
			errors: { extensions: Record<string, unknown> }[];
		};
		// graxia consumes `extensions.http` into the response status.
		expect(body.errors[0]?.extensions).toEqual({
			code: 'auth.errors.forbidden',
		});
	});

	test('statusExtension: false drops extensions.status of a guarded field and keeps the HTTP status', async () => {
		const response = await post(server({ statusExtension: false }), '{ me }');
		expect(response.status).toBe(401);
		const body = (await response.json()) as {
			errors: { extensions: Record<string, unknown> }[];
		};
		expect(body.errors[0]?.extensions['status']).toBeUndefined();
		expect(body.errors[0]?.extensions['code']).toBe(
			'auth.errors.unauthenticated',
		);
	});

	test('a refusal a resolver threw sees the context of its own operation, even with two in flight', async () => {
		const schema = fixtureSchema();
		const field = schema.getQueryType()?.getFields()['free'];
		let release: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		let arrived = 0;
		if (field) {
			field.resolve = (async () => {
				arrived++;
				if (arrived === 2) release();
				await gate;
				throw new LimixRefusal('auth.errors.forbidden', 403);
			}) as never;
		}
		const seen: { lang: string; limix: boolean }[] = [];
		interface Host {
			request: Request;
			lang: string;
		}
		const options: LimixGraxiaOptions<Host> = {
			policy,
			claims: claimsOfRequest,
			mapRefusal: (_refusal, _at, ctx) => {
				seen.push({
					lang: ctx.lang,
					limix: (ctx as { limix?: unknown }).limix !== undefined,
				});
				return { code: `${ctx.lang}.refused` };
			},
		};
		const graxia = createGraxia({
			schema: guardSchema(schema, options),
			plugins: [limixGraxia(options)],
			context: ({ request }: { request: Request }) => ({
				request,
				lang: request.headers.get('x-lang') ?? 'none',
			}),
			onUnexpected: false,
		});
		const [fr, en] = await Promise.all([
			post(graxia, '{ free }', { 'x-lang': 'fr' }),
			post(graxia, '{ free }', { 'x-lang': 'en' }),
		]);
		const code = async (response: Response) =>
			((await response.json()) as { errors: { message: string }[] }).errors[0]
				?.message;
		expect(await code(fr)).toBe('fr.refused');
		expect(await code(en)).toBe('en.refused');
		expect(seen.map((s) => s.lang).sort()).toEqual(['en', 'fr']);
		// the context the hook sees is the one carrying `limix` (the plugin's addition)
		expect(seen.every((s) => s.limix)).toBe(true);
	});

	test('a plain error shaped like a refusal stays masked', async () => {
		const schema = fixtureSchema();
		const field = schema.getQueryType()?.getFields()['free'];
		if (field) {
			field.resolve = (() => {
				throw Object.assign(new Error('internal detail'), {
					code: 'auth.errors.forbidden',
					status: 403,
					params: { why: 1 },
				});
			}) as never;
		}
		const options = { policy, claims: claimsOfRequest };
		const graxia = createGraxia({
			schema: guardSchema(schema, options),
			plugins: [limixGraxia(options)],
			context: ({ request }: { request: Request }) => ({ request }),
			onUnexpected: false,
		});
		const response = await post(graxia, '{ free }');
		const text = await response.text();
		expect(text).not.toContain('internal detail');
		expect(text).not.toContain('auth.errors.forbidden');
		expect(response.status).toBe(200);
	});
});
