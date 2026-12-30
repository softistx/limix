import { describe, expect, test } from 'bun:test';
import { alxia } from '@softistx/alxia';
import { compilePolicy, definePolicy, LimixRefusal } from '@softistx/limix';
import { buildSchema, type GraphQLObjectType } from 'graphql';
import { ok, whoOf } from '../app.fixtures';
import { limixGuard } from '../guard';
import { gqlPolicy, schema } from './graphql.fixtures';
import { limixGraphql } from './limix-graphql';

const tryOpen = (port: number, path: string) =>
	new Promise<string>((resolve) => {
		const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
		const timer = setTimeout(() => resolve('timeout'), 2000);
		ws.onmessage = (event) => {
			clearTimeout(timer);
			resolve(`message:${event.data}`);
			ws.close();
		};
		ws.onerror = () => {
			clearTimeout(timer);
			resolve('refused');
		};
	});

describe('a user websocket at the limixGraphql path', () => {
	test('is judged by the REST rules: an anonymous client is refused under deny', async () => {
		const app = alxia();
		const limix = { policy: gqlPolicy, claims: whoOf, app };
		app.use(limixGuard(limix));
		app.get('/open', ok);
		limixGraphql(app, { schema: schema(), limix });
		app.ws('/graphql', {
			async open(ws) {
				await ws.send('secret-over-socket');
			},
			message() {},
		});
		const server = await app.listen({ port: 0, hostname: '127.0.0.1' });
		try {
			expect(await tryOpen(server.port as number, '/graphql')).toBe('refused');
		} finally {
			await server.stop(true);
		}
	});
});

const policy = compilePolicy(
	definePolicy({
		limix: 1,
		global: { unmatched: 'deny' },
		graphql: {
			Query: { ping: { public: true } },
			Subscription: { ticks: { public: true } },
		},
	}),
);

/** The language each operation's context was opened with. */
const owners = new WeakMap<object, string>();

/** A subscription whose every event is a refusal thrown by its resolver, the two operations overlapping. */
function ticksSchema() {
	const schema = buildSchema(`
		type Query { ping: String }
		type Subscription { ticks(lang: String): String }
	`);
	let started = 0;
	let release: () => void = () => {};
	const both = new Promise<void>((resolve) => {
		release = resolve;
	});
	const ticks = (
		schema.getType('Subscription') as GraphQLObjectType
	).getFields()['ticks'];
	if (ticks) {
		ticks.subscribe = async function* (
			_source: unknown,
			args: { lang: string },
			ctx: object,
		) {
			// Over a socket the operations share the upgrade's request, so the
			// operation's own context object is what tells them apart.
			owners.set(ctx, args.lang);
			started++;
			if (started === 2) release();
			await both;
			yield { ticks: 'x' };
		} as never;
		ticks.resolve = (() => {
			throw new LimixRefusal('auth.errors.forbidden', 403);
		}) as never;
	}
	return schema;
}

const waitFor = <T>(socket: WebSocket, done: (messages: T[]) => boolean) =>
	new Promise<T[]>((resolve, reject) => {
		const messages: T[] = [];
		const timer = setTimeout(() => reject(new Error('timeout')), 4000);
		socket.addEventListener('message', (event) => {
			messages.push(JSON.parse(String(event.data)) as T);
			if (done(messages)) {
				clearTimeout(timer);
				resolve(messages);
			}
		});
	});

describe('limixGraphql, two subscriptions on one socket', () => {
	test('each refusal reaches mapRefusal with the context of its own operation', async () => {
		const app = alxia();
		const limix = { policy, claims: whoOf, app };
		app.use(limixGuard(limix));
		limixGraphql(app, {
			schema: ticksSchema(),
			limix,
			ws: true,
			mapRefusal: (_refusal, _at, ctx) => ({
				code: `${owners.get(ctx) ?? 'none'}.refused`,
			}),
		});
		const server = await app.listen({ port: 0, hostname: '127.0.0.1' });
		try {
			const socket = new WebSocket(
				`ws://127.0.0.1:${server.port}/graphql`,
				'graphql-transport-ws',
			);
			await new Promise((resolve, reject) => {
				socket.onopen = resolve;
				socket.onerror = reject;
			});
			const seen = waitFor<{
				id?: string;
				type: string;
				payload?: { errors?: { extensions: { code: string } }[] };
			}>(
				socket,
				(all) => all.filter((m) => m.type === 'complete').length === 2,
			);
			socket.send(JSON.stringify({ type: 'connection_init' }));
			const subscribe = (id: string, lang: string) =>
				socket.send(
					JSON.stringify({
						id,
						type: 'subscribe',
						payload: {
							query: 'subscription($lang: String) { ticks(lang: $lang) }',
							variables: { lang },
						},
					}),
				);
			subscribe('a', 'fr');
			subscribe('b', 'en');
			const messages = await seen;
			socket.close();
			const code = (id: string) =>
				messages.find((m) => m.id === id && m.type === 'next')?.payload
					?.errors?.[0]?.extensions.code;
			expect(code('a')).toBe('fr.refused');
			expect(code('b')).toBe('en.refused');
		} finally {
			await server.stop(true);
		}
	});
});
