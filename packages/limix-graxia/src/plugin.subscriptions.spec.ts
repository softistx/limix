import { describe, expect, test } from 'bun:test';
import { createGraxia } from '@softistx/graxia';
import {
	type CompiledPolicy,
	LimixRefusal,
	mutableSource,
	type PolicySource,
} from '@softistx/limix';
import { GraphQLError } from 'graphql';
import { guardSchema } from './guard';
import type { LimixGraxiaOptions } from './options';
import { limixGraxia } from './plugin';
import { claims, fixtureSchema, policy } from './schema.fixtures';

function server(
	source: CompiledPolicy | PolicySource = policy,
	schema = fixtureSchema(),
) {
	const options = {
		policy: source,
		claims: (ctx: { request: Request }) =>
			ctx.request.headers.get('x-user') === null ? claims.anon : claims.reader,
	};
	return createGraxia({
		schema: guardSchema(schema, options),
		plugins: [limixGraxia(options)],
		context: ({ request }: { request: Request }) => ({ request }),
		onUnexpected: false,
	});
}

const sse = (
	graxia: ReturnType<typeof server>,
	headers: Record<string, string> = {},
) =>
	graxia.fetch(
		new Request('http://graxia.test/graphql', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				accept: 'text/event-stream',
				...headers,
			},
			body: JSON.stringify({
				query: 'subscription { noteChanged(id: 1) { title } }',
			}),
		}),
	);

describe('limixGraxia(), subscriptions over SSE', () => {
	test('an allowed caller receives each event', async () => {
		const response = await sse(server(), { 'x-user': '1' });
		expect(response.status).toBe(200);
		const text = await response.text();
		expect(text).toContain('"noteChanged":{"title":"A"}');
		expect(text).toContain('"noteChanged":{"title":"B"}');
	});

	test('a refusal at subscribe is sent as an error, with no event', async () => {
		const response = await sse(server());
		expect(response.status).toBe(401);
		const text = await response.text();
		expect(text).toContain('auth.errors.unauthenticated');
		expect(text).not.toContain('"title"');
	});

	test('no policy held refuses the subscription as unavailable', async () => {
		const text = await (
			await sse(server(mutableSource()), { 'x-user': '1' })
		).text();
		expect(text).toContain('limix.errors.unavailable');
	});

	test('a refusal thrown inside an event sees the context of its own operation', async () => {
		const schema = fixtureSchema();
		const field = schema.getSubscriptionType()?.getFields()['noteChanged'];
		let seen = 0;
		if (field) {
			field.resolve = ((payload: unknown) => {
				if (seen++ === 0) throw new LimixRefusal('auth.errors.forbidden', 403);
				return payload;
			}) as never;
		}
		const options: LimixGraxiaOptions<{ request: Request; lang: string }> = {
			policy,
			claims: (ctx) =>
				ctx.request.headers.get('x-user') === null
					? claims.anon
					: claims.reader,
			mapRefusal: (_refusal, _at, ctx) => ({
				code: `${ctx.lang}.refused`,
				...((ctx as { limix?: unknown }).limix === undefined
					? { status: 500 }
					: {}),
			}),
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
		const text = await (
			await sse(graxia as never, { 'x-user': '1', 'x-lang': 'fr' })
		).text();
		expect(text).toContain('"code":"fr.refused"');
		expect(text).toContain('"status":403');
		expect(text).toContain('"noteChanged":{"title":"B"}');
	});

	test('two overlapping subscriptions each see their own context on every event', async () => {
		const schema = fixtureSchema();
		const field = schema.getSubscriptionType()?.getFields()['noteChanged'];
		let started = 0;
		let release: () => void = () => {};
		const both = new Promise<void>((resolve) => {
			release = resolve;
		});
		if (field) {
			field.subscribe = async function* () {
				started++;
				if (started === 2) release();
				await both;
				yield { id: '1', title: 'A', body: 'ba' };
				yield { id: '2', title: 'B', body: 'bb' };
			} as never;
			field.resolve = (() => {
				throw new LimixRefusal('auth.errors.forbidden', 403);
			}) as never;
		}
		const options: LimixGraxiaOptions<{ request: Request; lang: string }> = {
			policy,
			claims: () => claims.reader,
			mapRefusal: (_refusal, _at, ctx) => ({ code: `${ctx.lang}.refused` }),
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
		const [fr, en] = await Promise.all(
			['fr', 'en'].map(async (lang) =>
				(await sse(graxia as never, { 'x-user': '1', 'x-lang': lang })).text(),
			),
		);
		expect(fr).toContain('"code":"fr.refused"');
		expect(fr).not.toContain('en.refused');
		expect(en).toContain('"code":"en.refused"');
		expect(en).not.toContain('fr.refused');
	});

	test('a refusal a resolver throws inside an event is remapped, and the stream goes on', async () => {
		const schema = fixtureSchema();
		const field = schema.getSubscriptionType()?.getFields()['noteChanged'];
		let seen = 0;
		if (field) {
			field.resolve = ((payload: unknown) => {
				if (seen++ === 0) throw new LimixRefusal('auth.errors.forbidden', 403);
				return payload;
			}) as never;
		}
		const text = await (
			await sse(server(policy, schema), { 'x-user': '1' })
		).text();
		expect(text).toContain('"code":"auth.errors.forbidden"');
		expect(text).toContain('"status":403');
		expect(text).toContain('"noteChanged":{"title":"B"}');
	});

	test('a chunk with no context yet keeps its own code and http status, whatever mapRefusal does', () => {
		const options = {
			policy,
			claims: () => claims.reader,
			mapRefusal: () => {
				throw new Error('mapRefusal must not run without a context');
			},
		} satisfies LimixGraxiaOptions;
		const hooks = limixGraxia(options) as unknown as {
			onResultChunk: (input: {
				chunk: unknown;
				setChunk: (chunk: unknown) => void;
				state: { get: (key: unknown) => unknown };
			}) => void;
		};
		const refusal = new LimixRefusal('auth.errors.forbidden', 403);
		const failure = new GraphQLError('x', {
			path: ['me'],
			originalError: refusal,
		});
		let sent: { errors: GraphQLError[] } | undefined;
		hooks.onResultChunk({
			chunk: { errors: [failure] },
			setChunk: (chunk) => {
				sent = chunk as { errors: GraphQLError[] };
			},
			state: { get: () => undefined },
		});
		expect(sent?.errors[0]?.extensions).toMatchObject({
			code: 'auth.errors.forbidden',
			status: 403,
			http: { status: 403 },
		});
	});

	test('statusExtension: false with a mapRefusal reading the context, on overlapping subscriptions, leaves extensions.status off', async () => {
		const schema = fixtureSchema();
		const field = schema.getSubscriptionType()?.getFields()['noteChanged'];
		let started = 0;
		let release: () => void = () => {};
		const both = new Promise<void>((resolve) => {
			release = resolve;
		});
		if (field) {
			field.subscribe = async function* () {
				started++;
				if (started === 2) release();
				await both;
				yield { id: '1', title: 'A', body: 'ba' };
			} as never;
			field.resolve = (() => {
				throw new LimixRefusal('auth.errors.forbidden', 403);
			}) as never;
		}
		const options: LimixGraxiaOptions<{ request: Request; lang: string }> = {
			policy,
			claims: () => claims.reader,
			statusExtension: false,
			mapRefusal: (_refusal, _at, ctx) => ({ code: `${ctx.lang}.refused` }),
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
		const [fr, en] = await Promise.all(
			['fr', 'en'].map(async (lang) =>
				(await sse(graxia as never, { 'x-user': '1', 'x-lang': lang })).text(),
			),
		);
		expect(fr).toContain('"code":"fr.refused"');
		expect(en).toContain('"code":"en.refused"');
		expect(fr).not.toContain('"status"');
		expect(en).not.toContain('"status"');
	});
});
