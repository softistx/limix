import { describe, expect, mock, spyOn, test } from 'bun:test';
import { alxia } from '@softistx/alxia';
import { compilePolicy, definePolicy, mutableSource } from '@softistx/limix';
import {
	call,
	fakeRelations,
	ok,
	policy,
	routesOn,
	whoOf,
	withRelations,
} from './app.fixtures';
import { createAuthz } from './authz';
import { gqlPolicy, query, schema } from './graphql/graphql.fixtures';
import { limixGraphql } from './graphql/limix-graphql';
import { principalClaims } from './principal';

describe('createAuthz', () => {
	test('allows and denies by the rules', async () => {
		const authz = createAuthz({ policy: policy, claims: whoOf });
		const app = alxia();
		app.use(authz.guard(app));
		routesOn(app);
		expect((await call(app, '/open')).status).toBe(200);
		expect((await call(app, '/me')).status).toBe(401);
		expect((await call(app, '/me', { who: 'reader' })).status).toBe(200);
	});

	test('mapRefusal rewords a REST refusal', async () => {
		const authz = createAuthz({
			policy: policy,
			claims: whoOf,
			mapRefusal: (refusal) =>
				refusal.status === 401 ? { code: 'UNAUTHENTICATED' } : undefined,
		});
		const app = alxia();
		app.use(authz.guard(app));
		routesOn(app);
		const res = await call(app, '/me');
		expect([res.status, await res.json()]).toEqual([
			401,
			{ code: 'UNAUTHENTICATED' },
		]);
	});

	test('relations reach the guard', async () => {
		const authz = createAuthz({
			policy: withRelations,
			claims: whoOf,
			relations: fakeRelations(['note:n1']),
		});
		const app = alxia();
		app.use(authz.guard(app));
		app.get('/notes/:id', ok);
		expect((await call(app, '/notes/n1', { who: 'reader' })).status).toBe(200);
		expect((await call(app, '/notes/n2', { who: 'reader' })).status).toBe(404);
	});

	test('rules that use relations without a checker throw when createAuthz is called', () => {
		expect(() => createAuthz({ policy: withRelations, claims: whoOf })).toThrow(
			/^createAuthz\(\): the rules use relations/,
		);
	});

	test('graphql serves GraphQL behind the same rules, with the wording', async () => {
		const authz = createAuthz({
			policy: gqlPolicy,
			claims: whoOf,
			mapRefusal: (refusal) =>
				refusal.status === 401
					? { code: 'UNAUTHENTICATED', detail: 'Sign in' }
					: undefined,
		});
		const app = alxia();
		app.use(authz.guard(app));
		app.get('/open', ok);
		limixGraphql(app, { schema: schema(), ...authz.graphql(app) });
		const open = await query(app, '{ open }');
		expect(open.status).toBe(200);
		const refused = await query(app, '{ me }');
		expect(refused.status).toBe(401);
		expect((await refused.json()).errors[0]).toMatchObject({
			message: 'Sign in',
			extensions: { code: 'UNAUTHENTICATED' },
		});
		expect((await query(app, '{ me }', 'reader')).status).toBe(200);
	});

	test('a Response answer is a REST answer only: GraphQL keeps the default', async () => {
		const authz = createAuthz({
			policy: gqlPolicy,
			claims: whoOf,
			mapRefusal: () => new Response('no', { status: 401 }),
		});
		const app = alxia();
		app.use(authz.guard(app));
		app.get('/open', ok);
		limixGraphql(app, { schema: schema(), ...authz.graphql(app) });
		const refused = await query(app, '{ me }');
		expect((await refused.json()).errors[0].extensions.code).toBe(
			'auth.errors.unauthenticated',
		);
	});

	test('principalClaims plugs into claims', async () => {
		const rules = compilePolicy(
			definePolicy({
				limix: 1,
				global: { unmatched: 'deny' },
				rest: { '/r': { GET: { permissions: [['reports:read']] } } },
			}),
		);
		const authz = createAuthz({
			policy: rules,
			claims: principalClaims((ctx: { request: Request }) => {
				const scope = ctx.request.headers.get('x-scope');
				return scope === null
					? undefined
					: { sub: 'u1', scopes: scope.split(' ') };
			}),
		});
		const app = alxia();
		app.use(authz.guard(app));
		app.get('/r', ok);
		expect((await call(app, '/r')).status).toBe(401);
		const withScope = (scope: string) =>
			call(app, '/r', { headers: { 'x-scope': scope } });
		expect((await withScope('reports:read')).status).toBe(200);
		expect((await withScope('other')).status).toBe(403);
	});

	test('wrong options throw naming createAuthz()', () => {
		expect(() => createAuthz(undefined as never)).toThrow(
			/^createAuthz\(\): pass the options/,
		);
		expect(() => createAuthz({ claims: whoOf } as never)).toThrow(
			/pass `policy`/,
		);
		expect(() => createAuthz({ policy } as never)).toThrow(
			/^createAuthz\(\): pass `claims`, a function/,
		);
		expect(() => createAuthz({ policy: 1, claims: whoOf } as never)).toThrow(
			/^createAuthz\(\): pass `policy`, a compiled policy or a policy source/,
		);
		expect(() =>
			createAuthz({ policy, claims: whoOf, mapRefusal: 1 } as never),
		).toThrow(/^createAuthz\(\): `mapRefusal` is a function/);
	});

	test('options(app) is one object per app, so one outage is reported once', async () => {
		const source = mutableSource(gqlPolicy);
		const calls = { n: 0 };
		const authz = createAuthz({
			policy: source,
			claims: whoOf,
			onUnavailable: () => calls.n++,
		});
		const app = alxia();
		expect(authz.options(app)).toBe(authz.options(app));
		expect(authz.graphql(app).limix).toBe(authz.options(app));
		expect(authz.options(app)).not.toBe(authz.options(alxia()));
		app.use(authz.guard(app));
		app.get('/open', ok);
		limixGraphql(app, { schema: schema(), ...authz.graphql(app) });
		source.swap(null);
		expect((await call(app, '/open')).status).toBe(503);
		expect((await query(app, '{ open }')).status).toBe(503);
		expect(calls.n).toBe(1);
	});

	test('one mismatch is reported once for REST and GraphQL', async () => {
		const mismatch = compilePolicy(
			definePolicy({
				limix: 1,
				global: { unmatched: 'deny' },
				rest: { '/ghost': { GET: { public: true } } },
				graphql: { Query: { open: { public: true } } },
			}),
		);
		const reports: (readonly string[])[] = [];
		const authz = createAuthz({
			policy: mutableSource(mismatch),
			claims: whoOf,
			onMismatch: (problems) => reports.push(problems),
		});
		const app = alxia();
		app.use(authz.guard(app));
		app.get('/open', ok);
		limixGraphql(app, { schema: schema(), ...authz.graphql(app) });
		await call(app, '/open');
		await query(app, '{ open }');
		await call(app, '/open');
		expect(reports.length).toBe(1);
	});

	test('status and params pass through to a GraphQL field', async () => {
		const authz = createAuthz({
			policy: gqlPolicy,
			claims: whoOf,
			mapRefusal: (refusal) =>
				refusal.status === 401
					? { code: 'LOGIN', status: 418, params: { why: 'x' } }
					: undefined,
		});
		const app = alxia();
		app.use(authz.guard(app));
		app.get('/open', ok);
		limixGraphql(app, { schema: schema(), ...authz.graphql(app) });
		const res = await query(app, '{ me }');
		expect(res.status).toBe(418);
		expect((await res.json()).errors[0].extensions).toMatchObject({
			code: 'LOGIN',
			status: 418,
			params: { why: 'x' },
		});
	});

	test('a malformed principal reaches alxia error handling as a 500', async () => {
		const rules = compilePolicy(
			definePolicy({
				limix: 1,
				global: { unmatched: 'deny' },
				rest: { '/r': { GET: { authenticated: true } } },
			}),
		);
		const authz = createAuthz({
			policy: rules,
			claims: principalClaims(() => ({ sub: '', scopes: [] })),
		});
		const app = alxia();
		app.use(authz.guard(app));
		app.get('/r', ok);
		spyOn(console, 'error').mockImplementation(() => {});
		expect((await call(app, '/r')).status).toBe(500);
		mock.restore();
	});

	test('principalClaims reads ctx.principal by default', async () => {
		const claims = principalClaims();
		expect(await claims({})).toEqual({ authenticated: false });
		expect(
			await claims({ principal: { sub: 'u1', scopes: ['a'] } }),
		).toMatchObject({
			authenticated: true,
			scope: 'a',
		});
	});
});
