import { describe, expect, test } from 'bun:test';
import { alxia } from '@softistx/alxia';
import { compilePolicy, definePolicy } from '@softistx/limix';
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
		const authz = createAuthz({ rules: policy, claims: whoOf });
		const app = alxia();
		app.use(authz.guard(app));
		routesOn(app);
		expect((await call(app, '/open')).status).toBe(200);
		expect((await call(app, '/me')).status).toBe(401);
		expect((await call(app, '/me', { who: 'reader' })).status).toBe(200);
	});

	test('mapRefusal rewords a REST refusal', async () => {
		const authz = createAuthz({
			rules: policy,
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
			rules: withRelations,
			claims: whoOf,
			relations: fakeRelations(['note:n1']),
		});
		const app = alxia();
		app.use(authz.guard(app));
		app.get('/notes/:id', ok);
		expect((await call(app, '/notes/n1', { who: 'reader' })).status).toBe(200);
		expect((await call(app, '/notes/n2', { who: 'reader' })).status).toBe(404);
	});

	test('rules that use relations without a checker throw at setup', () => {
		const authz = createAuthz({ rules: withRelations, claims: whoOf });
		const app = alxia();
		expect(() => authz.guard(app)).toThrow(/use relations/);
	});

	test('mount serves GraphQL behind the same rules, with the wording', async () => {
		const authz = createAuthz({
			rules: gqlPolicy,
			claims: whoOf,
			mapRefusal: (refusal) =>
				refusal.status === 401
					? { code: 'UNAUTHENTICATED', detail: 'Sign in' }
					: undefined,
		});
		const app = alxia();
		app.use(authz.guard(app));
		app.get('/open', ok);
		limixGraphql(app, { schema: schema(), ...authz.mount(app) });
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
			rules: gqlPolicy,
			claims: whoOf,
			mapRefusal: () => new Response('no', { status: 401 }),
		});
		const app = alxia();
		app.use(authz.guard(app));
		app.get('/open', ok);
		limixGraphql(app, { schema: schema(), ...authz.mount(app) });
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
			rules,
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
			/pass `rules`/,
		);
		expect(() => createAuthz({ rules: policy } as never)).toThrow(
			/pass `claims`/,
		);
	});
});
