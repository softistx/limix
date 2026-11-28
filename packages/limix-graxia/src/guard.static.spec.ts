import { describe, expect, test } from 'bun:test';
import { type Claims, compilePolicy, definePolicy } from '@softistx/limix';
import { guardSchema } from './guard';
import { as, guard, nestedOnly } from './guard.fixtures';
import { claims, fixtureSchema, run } from './schema.fixtures';

describe('guardSchema, static policy', () => {
	test('a public field answers anyone', async () => {
		const result = await run(guard(), '{ open }', as(claims.anon));
		expect(result).toEqual({ data: { open: 'open' } });
	});

	test('an anonymous caller is refused 401, an authenticated one without the role 403', async () => {
		const schema = guard();
		const anon = await run(schema, '{ me }', as(claims.anon));
		expect(anon.data).toEqual({ me: null });
		expect(anon.errors?.[0]?.extensions).toMatchObject({
			code: 'auth.errors.unauthenticated',
			status: 401,
			http: { status: 401 },
		});
		const reader = await run(schema, '{ secret }', as(claims.reader));
		expect(reader.errors?.[0]?.extensions).toMatchObject({
			code: 'auth.errors.forbidden',
			status: 403,
		});
		expect((await run(schema, '{ secret }', as(claims.admin))).data).toEqual({
			secret: 'secret',
		});
	});

	test('a root field no rule names is denied under unmatched: deny', async () => {
		const result = await run(guard(), '{ notes { id } }', as(claims.admin));
		expect(result.errors?.[0]?.extensions?.['code']).toBe(
			'auth.errors.forbidden',
		);
	});

	test('a nested refusal keeps the partial data and carries no http', async () => {
		const result = await run(
			guard(),
			'{ note(id: 1) { title body } }',
			as(claims.anon),
		);
		expect(result.data).toEqual({ note: null });
		const wide = guardSchema(fixtureSchema(), {
			policy: nestedOnly,
			claims: (ctx: { who: Claims }) => ctx.who,
		});
		const nested = await run(
			wide,
			'{ note(id: 1) { title body } }',
			as(claims.anon),
		);
		expect(nested.data).toEqual({ note: { title: 'T', body: null } });
		expect(nested.errors?.[0]?.extensions).toEqual({
			code: 'auth.errors.unauthenticated',
			status: 401,
		});
	});

	test('a mutation checks permissions', async () => {
		const schema = guard();
		const refused = await run(
			schema,
			'mutation { updateNote(id: 1) { id } }',
			as(claims.reader),
		);
		expect(refused.errors?.[0]?.extensions?.['status']).toBe(403);
		const done = await run(
			schema,
			'mutation { updateNote(id: 1) { id } }',
			as(claims.admin),
		);
		expect(done.data).toEqual({ updateNote: { id: '1' } });
	});

	test('a root-type field reached below another field carries no http', async () => {
		const schema = fixtureSchema(`
			type Query { secret: String }
			type Mutation { save: Saved }
			type Saved { ok: Boolean  query: Query }
		`);
		const mutation = schema.getMutationType()?.getFields()['save'];
		if (mutation) mutation.resolve = (() => ({ ok: true, query: {} })) as never;
		const guarded = guardSchema(schema, {
			policy: compilePolicy(
				definePolicy({
					limix: 1,
					global: { unmatched: 'allow' },
					graphql: { Query: { secret: { roles: [['admin']] } } },
				}),
			),
			claims: (ctx: { who: Claims }) => ctx.who,
		});
		const nested = await run(
			guarded,
			'mutation { save { ok query { secret } } }',
			as(claims.reader),
		);
		expect(nested.data).toEqual({
			save: { ok: true, query: { secret: null } },
		});
		expect(nested.errors?.[0]?.extensions?.['status']).toBe(403);
		expect(nested.errors?.[0]?.extensions?.['http']).toBeUndefined();
		const top = await run(guarded, '{ secret }', as(claims.reader));
		expect(top.errors?.[0]?.extensions?.['http']).toEqual({ status: 403 });
	});
});
