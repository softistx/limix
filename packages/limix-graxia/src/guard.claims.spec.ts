import { describe, expect, test } from 'bun:test';
import { compilePolicy, definePolicy } from '@softistx/limix';
import { printSchema } from 'graphql';
import { guardSchema } from './guard';
import { guard } from './guard.fixtures';
import { claims, fixtureSchema, policy, run, SDL } from './schema.fixtures';

describe('guardSchema, claims and options', () => {
	test('only governed fields are wrapped; the others keep their resolver', () => {
		const original = fixtureSchema();
		const next = guardSchema(original, { policy, claims: () => claims.admin });
		const field = (s: typeof next, t: string, f: string) =>
			(s.getType(t) as import('graphql').GraphQLObjectType).getFields()[f]
				?.resolve;
		expect(field(next, 'Note', 'title')).toBe(field(original, 'Note', 'title'));
		expect(field(next, 'Query', 'me')).not.toBe(field(original, 'Query', 'me'));
		expect(printSchema(next)).toBe(printSchema(original));
	});

	test('without the plugin claims are read per governed field, and mapRefusal rewords', async () => {
		let reads = 0;
		const schema = guardSchema(fixtureSchema(), {
			policy,
			claims: () => {
				reads++;
				return claims.anon;
			},
			mapRefusal: (r) => ({ code: `my.${r.code}`, status: 418 }),
		});
		const result = await run(schema, '{ me secret }', {});
		expect(reads).toBe(2);
		expect(result.errors?.map((e) => e.message)).toEqual([
			'my.auth.errors.unauthenticated',
			'my.auth.errors.unauthenticated',
		]);
		expect(result.errors?.[0]?.extensions?.['status']).toBe(418);
	});

	test('statusExtension: false drops extensions.status and keeps http.status on a refused field', async () => {
		const schema = guardSchema(fixtureSchema(), {
			policy,
			claims: () => claims.anon,
			statusExtension: false,
		});
		const result = await run(schema, '{ me secret }', {});
		expect(result.errors?.map((e) => e.extensions)).toEqual([
			{ code: 'auth.errors.unauthenticated', http: { status: 401 } },
			{ code: 'auth.errors.unauthenticated', http: { status: 401 } },
		]);
	});

	test('without the plugin mapRefusal sees the resolver context of its own call', async () => {
		const schema = guardSchema(fixtureSchema(), {
			policy,
			claims: () => claims.anon,
			mapRefusal: (_r, _at, ctx: { lang?: string }) => ({
				code: `${ctx.lang}.refused`,
			}),
		});
		const [fr, en] = await Promise.all([
			run(schema, '{ me }', { lang: 'fr' }),
			run(schema, '{ me }', { lang: 'en' }),
		]);
		expect(fr.errors?.[0]?.message).toBe('fr.refused');
		expect(en.errors?.[0]?.message).toBe('en.refused');
	});

	test('a relations function of the context reaches the rule', async () => {
		const withRelations = compilePolicy(
			definePolicy({
				limix: 1,
				global: { unmatched: 'allow' },
				graphql: {
					Query: {
						note: {
							authenticated: true,
							relations: [
								{
									require: [
										[{ relation: 'view', type: 'note', from: 'args.id' }],
									],
								},
							],
						},
					},
				},
			}),
		);
		const asked: unknown[] = [];
		const schema = guardSchema(fixtureSchema(), {
			policy: withRelations,
			claims: () => claims.reader,
			relations: () => ({
				check: async (queries) => {
					asked.push(...queries);
					return queries.map((q) => q.object.id === '1');
				},
			}),
		});
		expect((await run(schema, '{ note(id: 1) { id } }')).data).toEqual({
			note: { id: '1' },
		});
		const denied = await run(schema, '{ note(id: 2) { id } }');
		expect(denied.errors?.[0]?.extensions?.['status']).toBe(404);
		expect(asked).toHaveLength(2);
	});

	test('refuses a guarded schema, a bad option and a bad rule', () => {
		const once = guard();
		expect(() =>
			guardSchema(once, { policy, claims: () => claims.anon }),
		).toThrow('already guarded');
		expect(() => guardSchema(fixtureSchema(), {} as never)).toThrow(
			'guardSchema()',
		);
		expect(() =>
			guardSchema(fixtureSchema(SDL.replace('me: String', 'me: String!')), {
				policy,
				claims: () => claims.anon,
			}),
		).toThrow('Query.me');
	});

	test('claims that are not an object are a server error, not a refusal', async () => {
		const schema = guardSchema(fixtureSchema(), {
			policy,
			claims: () => null as never,
		});
		const result = await run(schema, '{ me }', {});
		expect(result.errors?.[0]?.originalError).toBeInstanceOf(TypeError);
	});

	test('a public field resolves without reading the claims', async () => {
		let reads = 0;
		const claimsFn = () => {
			reads++;
			throw new Error('db down');
		};
		const schema = guardSchema(fixtureSchema(), { policy, claims: claimsFn });
		const result = await run(schema, '{ open }', {});
		expect(result.errors).toBeUndefined();
		expect(reads).toBe(0);
	});

	test('a public non-null field builds under the default nonNull and resolves with a failing claims read', async () => {
		const health = compilePolicy(
			definePolicy({
				limix: 1,
				global: { unmatched: 'deny' },
				graphql: { Query: { health: { public: true } } },
			}),
		);
		const base = fixtureSchema('type Query { health: String! }');
		const field = base.getQueryType()?.getFields()['health'];
		if (field) field.resolve = () => 'ok';
		const schema = guardSchema(base, {
			policy: health,
			claims: () => {
				throw new Error('db down');
			},
		});
		const result = await run(schema, '{ health }', {});
		expect(result.errors).toBeUndefined();
		expect(result.data).toEqual({ health: 'ok' });
	});
});
