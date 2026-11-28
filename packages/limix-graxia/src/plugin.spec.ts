import { describe, expect, test } from 'bun:test';
import { createGraxia } from '@softistx/graxia';
import {
	compilePolicy,
	definePolicy,
	LimixRefusal,
	mutableSource,
} from '@softistx/limix';
import { guardSchema } from './guard';
import type { LimixGraxiaOptions } from './options';
import { limixGraxia } from './plugin';
import { claims, fixtureSchema, policy } from './schema.fixtures';

const claimsOfRequest = (ctx: { request: Request }) =>
	ctx.request.headers.get('x-user') === null ? claims.anon : claims.admin;

function server(extra: Record<string, unknown> = {}, source: unknown = policy) {
	const options = {
		policy: source as typeof policy,
		claims: claimsOfRequest,
		...extra,
	};
	return createGraxia({
		schema: guardSchema(fixtureSchema(), options),
		plugins: [limixGraxia(options)],
		context: ({ request }: { request: Request }) => ({ request }),
		onUnexpected: false,
	});
}

const post = (
	graxia: ReturnType<typeof server>,
	query: string,
	headers: Record<string, string> = {},
) =>
	graxia.fetch(
		new Request('http://graxia.test/graphql', {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...headers },
			body: JSON.stringify({ query }),
		}),
	);

describe('limixGraxia()', () => {
	test('serves an allowed request', async () => {
		const response = await post(server(), '{ me }', { 'x-user': '1' });
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ data: { me: 'me' } });
	});

	test('an anonymous root refusal answers 401, with its code and status in extensions only', async () => {
		const response = await post(server(), '{ me }');
		expect(response.status).toBe(401);
		const body = (await response.json()) as {
			errors: { extensions: Record<string, unknown> }[];
		};
		expect(body.errors[0]?.extensions).toEqual({
			code: 'auth.errors.unauthenticated',
			status: 401,
		});
	});

	test('reads the claims once for a query with a public and a guarded field, and never for a public one alone', async () => {
		let reads = 0;
		const counted = (ctx: { request: Request }) => {
			reads++;
			return claimsOfRequest(ctx);
		};
		const both = await post(server({ claims: counted }), '{ open me }', {
			'x-user': '1',
		});
		expect(await both.json()).toEqual({ data: { open: 'open', me: 'me' } });
		expect(reads).toBe(1);
		reads = 0;
		const alone = await post(server({ claims: counted }), '{ open }');
		expect(await alone.json()).toEqual({ data: { open: 'open' } });
		expect(reads).toBe(0);
	});

	test('a public field answers though the claims would throw', async () => {
		const failing = () => {
			throw new Error('db down');
		};
		const response = await post(server({ claims: failing }), '{ open }');
		expect(await response.json()).toEqual({ data: { open: 'open' } });
	});

	test('no policy held answers 503 with retry-after', async () => {
		const response = await post(server({}, mutableSource()), '{ open }', {
			'x-user': '1',
		});
		expect(response.status).toBe(503);
		expect(response.headers.get('retry-after')).toBe('5');
	});

	test('a nested refusal stays a 200 with partial data', async () => {
		const open = server();
		const response = await post(open, '{ open note(id: 1) { id } }');
		expect(response.status).toBe(401);
		const wide = server({
			policy: (await import('@softistx/limix')).compilePolicy(
				(await import('@softistx/limix')).definePolicy({
					limix: 1,
					global: { unmatched: 'allow' },
					graphql: { Note: { body: { authenticated: true } } },
				}),
			),
		});
		const nested = await post(wide, '{ note(id: 1) { title body } }');
		expect(nested.status).toBe(200);
		expect(((await nested.json()) as { data: unknown }).data).toEqual({
			note: { title: 'T', body: null },
		});
	});

	test('a root-type field refused below a mutation answers 200 with partial data', async () => {
		const schema = fixtureSchema(`
			type Query { secret: String }
			type Mutation { save: Saved }
			type Saved { ok: Boolean  query: Query }
		`);
		const save = schema.getMutationType()?.getFields()['save'];
		if (save) save.resolve = (() => ({ ok: true, query: {} })) as never;
		const options = { policy, claims: claimsOfRequest };
		const graxia = createGraxia({
			schema: guardSchema(schema, {
				...options,
				policy: compilePolicy(
					definePolicy({
						limix: 1,
						global: { unmatched: 'allow' },
						graphql: { Query: { secret: { roles: [['admin']] } } },
					}),
				),
			}),
			plugins: [limixGraxia(options)],
			context: ({ request }: { request: Request }) => ({ request }),
			onUnexpected: false,
		});
		const response = await post(
			graxia,
			'mutation { save { ok query { secret } } }',
		);
		expect(response.status).toBe(200);
		const body = (await response.json()) as {
			errors: { extensions: Record<string, unknown> }[];
		};
		expect(body.errors[0]?.extensions['status']).toBe(401);
		expect(body.errors[0]?.extensions['http']).toBeUndefined();
	});

	test('mapRefusal rewords the code the client sees', async () => {
		const response = await post(
			server({ mapRefusal: () => ({ code: 'mine', status: 418 }) }),
			'{ me }',
		);
		expect(response.status).toBe(418);
		const body = (await response.json()) as { errors: { message: string }[] };
		expect(body.errors[0]?.message).toBe('mine');
	});

	test('claims are read once, through ctx.limix', async () => {
		let reads = 0;
		const graxia = server({
			claims: (ctx: { request: Request }) => {
				reads++;
				return claimsOfRequest(ctx);
			},
		});
		await post(graxia, '{ me secret open }', { 'x-user': '1' });
		expect(reads).toBe(1);
	});

	test('refuses to start on a schema guardSchema did not make', async () => {
		const unguarded = createGraxia({
			schema: fixtureSchema(),
			plugins: [limixGraxia({ policy, claims: claimsOfRequest })],
			context: ({ request }: { request: Request }) => ({ request }),
			onUnexpected: false,
		});
		await expect(unguarded.ready).rejects.toThrow(
			'was not made by guardSchema',
		);
	});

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

	test('refuses bad options at construction', () => {
		expect(() => limixGraxia({ policy } as never)).toThrow('limixGraxia()');
	});
});
