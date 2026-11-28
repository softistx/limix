import { describe, expect, it } from 'bun:test';
import { definePolicy } from '../define';
import { RulesError } from '../error';
import { EXAMPLE_POLICY } from '../example.fixtures';
import { parseRules } from '../parse';
import { compilePolicy } from './index';

const workingHours = () => true;

describe('compilePolicy', () => {
	it('builds the REST route table by method, in document order, with basePath', () => {
		const policy = compilePolicy(EXAMPLE_POLICY, {
			conditions: { workingHours },
		});
		expect(policy.global).toEqual({ basePath: '/api', unmatched: 'deny' });
		expect([...policy.restRoutesByMethod.keys()].sort()).toEqual([
			'DELETE',
			'GET',
			'PUT',
		]);
		expect(policy.restRoutesByMethod.get('GET')?.map((r) => r.pattern)).toEqual(
			['/api/documents', '/api/health'],
		);
		const put = policy.restRoutesByMethod.get('PUT')?.[0];
		expect(put?.matcher('/api/documents/42')).toMatchObject({
			params: { id: '42' },
		});
		expect(put?.conditions).toEqual([
			{ name: 'workingHours', check: workingHours },
		]);
		expect(put?.readsBody).toBe(false);
	});

	it('builds the GraphQL field table', () => {
		const policy = compilePolicy(EXAMPLE_POLICY, {
			conditions: { workingHours },
		});
		expect(Object.keys(policy.graphql ?? {})).toEqual(['Query', 'Mutation']);
		expect(policy.graphql?.['Mutation']?.['updateNote']?.rule.roles).toEqual([
			['editor', 'reviewer'],
			['admin'],
		]);
	});

	it('flags a route whose relation reads the body', () => {
		const rules = definePolicy({
			limix: 1,
			global: { unmatched: 'allow' },
			rest: {
				'/a': {
					POST: {
						relations: [
							{
								require: [
									[{ relation: 'edit', type: 'doc', from: 'json.docId' }],
								],
							},
						],
					},
				},
			},
		});
		expect(
			compilePolicy(rules).restRoutesByMethod.get('POST')?.[0]?.readsBody,
		).toBe(true);
	});

	it('throws on an unknown condition name, listing every one with its path', () => {
		const rules = definePolicy({
			limix: 1,
			global: { unmatched: 'allow' },
			rest: { '/a': { GET: { when: ['known', 'nope'] } } },
			graphql: { Query: { a: { when: ['gone'] } } },
		});
		let error: unknown;
		try {
			compilePolicy(rules, { conditions: { known: () => true } });
		} catch (e) {
			error = e;
		}
		expect(error).toBeInstanceOf(RulesError);
		expect((error as RulesError).issues).toEqual([
			{
				path: "rest['/a'].GET.when[1]",
				message: 'unknown condition `nope`: registered known',
			},
			{
				path: 'graphql.Query.a.when[0]',
				message: 'unknown condition `gone`: registered known',
			},
		]);
	});

	describe('condition registrations', () => {
		const rules = definePolicy({
			limix: 1,
			global: { unmatched: 'deny' },
			rest: { '/a': { GET: { when: ['gate'] } } },
			graphql: { Query: { a: { when: ['gate'] } } },
		});
		const compileWith = (gate: unknown) =>
			compilePolicy(rules, { conditions: { gate } as never });
		const issuesOf = (gate: unknown) => {
			try {
				compileWith(gate);
			} catch (error) {
				if (error instanceof RulesError) return error.issues;
				throw error;
			}
			return [];
		};

		it('accepts a bare function, { check } and { check, code }', async () => {
			const check = () => true;
			const shape = (policy: ReturnType<typeof compileWith>) =>
				policy.restRoutes[0]?.conditions.map(({ name, code }) => ({
					name,
					code,
				}));
			expect(shape(compileWith(check))).toEqual([
				{ name: 'gate', code: undefined },
			]);
			expect(shape(compileWith({ check }))).toEqual([
				{ name: 'gate', code: undefined },
			]);
			const coded = compileWith({ check, code: 'auth.errors.x' });
			expect(shape(coded)).toEqual([{ name: 'gate', code: 'auth.errors.x' }]);
			expect(coded.graphql?.['Query']?.['a']?.conditions[0]?.code).toBe(
				'auth.errors.x',
			);
			expect(
				await coded.restRoutes[0]?.conditions[0]?.check({ claims: {} }),
			).toBe(true);
		});

		it('refuses an entry that is no function nor { check, code? }, once, naming the field', () => {
			const check = () => true;
			const shape = 'a condition is a function or `{ check, code? }`';
			const cases: [unknown, string][] = [
				[{ code: 'x' }, `${shape}: \`check\` must be a function`],
				[{ check: 1 }, `${shape}: \`check\` must be a function`],
				[{ check, code: '' }, `${shape}: \`code\` must be a non-blank string`],
				[
					{ check, code: '  ' },
					`${shape}: \`code\` must be a non-blank string`,
				],
				[{ check, code: 3 }, `${shape}: \`code\` must be a non-blank string`],
				['nope', shape],
				[null, shape],
				[{}, `${shape}: \`check\` must be a function`],
			];
			for (const [bad, message] of cases) {
				expect(issuesOf(bad)).toEqual([{ path: 'conditions.gate', message }]);
			}
		});

		it('skips an entry whose value is undefined, as if absent', () => {
			expect(issuesOf(undefined)).toEqual([
				{
					path: "rest['/a'].GET.when[0]",
					message: 'unknown condition `gate`: registered none',
				},
				{
					path: 'graphql.Query.a.when[0]',
					message: 'unknown condition `gate`: registered none',
				},
			]);
			const unused = definePolicy({ limix: 1, global: { unmatched: 'deny' } });
			expect(() =>
				compilePolicy(unused, { conditions: { idle: undefined as never } }),
			).not.toThrow();
		});

		it('throws a TypeError naming the condition when reading its entry throws', () => {
			const entry = {
				get check(): never {
					throw new Error('boom');
				},
			};
			expect(() => compileWith(entry)).toThrow(
				/TypeError|condition "gate".*boom/,
			);
			try {
				compileWith(entry);
			} catch (error) {
				expect(error).toBeInstanceOf(TypeError);
				expect((error as Error).message).toContain('"gate"');
				expect((error as Error).message).toContain('boom');
			}
		});

		it('checks an entry no rule names too', () => {
			const unused = definePolicy({ limix: 1, global: { unmatched: 'deny' } });
			expect(() =>
				compilePolicy(unused, { conditions: { idle: { check: 1 } as never } }),
			).toThrow(/conditions\.idle/);
		});

		it('calls a method check on its entry, so `this` works', async () => {
			class Gate {
				readonly code = 'auth.errors.x';
				open = true;
				check() {
					return this.open;
				}
			}
			const policy = compileWith(new Gate());
			const condition = policy.restRoutes[0]?.conditions[0];
			expect(await condition?.check({ claims: {} })).toBe(true);
			expect(condition?.code).toBe('auth.errors.x');
		});

		it('reads a getter once: it cannot pass validation then answer another code', () => {
			let reads = 0;
			const entry = {
				check: () => true,
				get code() {
					reads++;
					return reads === 1 ? 'auth.errors.ok' : (7 as never);
				},
			};
			const policy = compileWith(entry);
			expect(policy.restRoutes[0]?.conditions[0]?.code).toBe('auth.errors.ok');
			expect(reads).toBe(1);
		});
	});

	it('does not take Object.prototype members for conditions', () => {
		const rules = definePolicy({
			limix: 1,
			global: { unmatched: 'allow' },
			rest: { '/a': { GET: { when: ['toString'] } } },
		});
		expect(() => compilePolicy(rules)).toThrow(
			/unknown condition `toString`: registered none/,
		);
	});

	it('refuses contradictory rules', () => {
		const rules = definePolicy({
			limix: 1,
			global: { unmatched: 'allow' },
			rest: { '/a': { GET: { public: true, authenticated: true } } },
			graphql: {
				Query: {
					a: {
						public: true,
						relations: [{ require: [[{ relation: 'view', type: 'doc' }]] }],
					},
				},
			},
		});
		expect(() => compilePolicy(rules)).toThrow(
			/`authenticated` and `public` are contradictory/,
		);
		expect(() => compilePolicy(rules)).toThrow(
			/`public` and `relations` are contradictory/,
		);
	});

	it('refuses public beside roles, permissions or when, REST and GraphQL', () => {
		const rules = definePolicy({
			limix: 1,
			global: { unmatched: 'allow' },
			rest: {
				'/a': { GET: { public: true, roles: [['admin']] } },
				'/b': { GET: { public: true, permissions: [['p']], when: ['c'] } },
			},
			graphql: { Query: { a: { public: true, roles: [['admin']] } } },
		});
		let error: unknown;
		try {
			compilePolicy(rules, { conditions: { c: () => true } });
		} catch (e) {
			error = e;
		}
		expect((error as RulesError).issues.map((i) => i.path)).toEqual([
			"rest['/a'].GET",
			"rest['/b'].GET",
			"rest['/b'].GET",
			'graphql.Query.a',
		]);
		expect((error as RulesError).issues.map((i) => i.message)).toEqual([
			expect.stringContaining('`public` and `roles` are contradictory'),
			expect.stringContaining('`public` and `permissions` are contradictory'),
			expect.stringContaining('`public` and `when` are contradictory'),
			expect.stringContaining('`public` and `roles` are contradictory'),
		]);
	});

	it('reports every invalid path pattern together with the other issues', () => {
		const rules = definePolicy({
			limix: 1,
			global: { unmatched: 'allow' },
			rest: {
				'/a/:': { GET: {} },
				'/ok': { GET: { when: ['gone'] } },
				'/b/(': { GET: {} },
			},
		});
		let error: unknown;
		try {
			compilePolicy(rules);
		} catch (e) {
			error = e;
		}
		expect(error).toBeInstanceOf(RulesError);
		const issues = (error as RulesError).issues;
		expect(issues.map((i) => i.path)).toEqual([
			"rest['/a/:']",
			"rest['/ok'].GET.when[0]",
			"rest['/b/(']",
		]);
		expect(issues[0]?.message).toStartWith('invalid path pattern: ');
		expect(issues[2]?.message).toStartWith('invalid path pattern: ');
	});

	describe('relation terms naming a constant object id', () => {
		const termPath = (path: string) =>
			`rest['${path}'].GET.relations[0].require[0][0]`;
		const compileTerm = (term: object, path = '/platform/settings') =>
			compilePolicy({
				limix: 1,
				global: { unmatched: 'allow' },
				rest: {
					[path]: { GET: { relations: [{ require: [[term]] }] } },
				},
			} as never);
		const issuesOf = (term: object) => {
			try {
				compileTerm(term);
			} catch (error) {
				if (error instanceof RulesError) return error.issues;
				throw error;
			}
			throw new Error('expected a RulesError');
		};

		it('accepts `const` on a pattern with no :id', () => {
			expect(() =>
				compileTerm({ relation: 'edit', type: 'platform', const: 'main' }),
			).not.toThrow();
		});

		it('refuses `const` together with `from`, with its path', () => {
			expect(
				issuesOf({
					relation: 'edit',
					type: 'platform',
					const: 'main',
					from: 'param.id',
				}),
			).toEqual([
				{
					path: `${termPath('/platform/settings')}.const`,
					message:
						'`const` and `from` are exclusive: a term names its object id or reads it from the request',
				},
			]);
		});

		it('refuses an empty and a non-string `const`, with its path', () => {
			for (const value of ['', '  ', 1]) {
				expect(
					issuesOf({ relation: 'edit', type: 'platform', const: value }),
				).toEqual([
					{
						path: `${termPath('/platform/settings')}.const`,
						message: '`const` must be a non-blank string',
					},
				]);
			}
		});

		it('refuses them on GraphQL too', () => {
			try {
				compilePolicy({
					limix: 1,
					global: { unmatched: 'allow' },
					graphql: {
						Query: {
							platform: {
								relations: [
									{
										require: [
											[
												{
													relation: 'view',
													type: 'platform',
													const: 'main',
													from: 'args.id',
												},
											],
										],
									},
								],
							},
						},
					},
				} as never);
				throw new Error('expected a RulesError');
			} catch (error) {
				expect(error).toBeInstanceOf(RulesError);
				expect((error as RulesError).issues.map((i) => i.path)).toEqual([
					'graphql.Query.platform.relations[0].require[0][0].const',
				]);
			}
		});
	});

	describe('relation terms reading a path parameter', () => {
		const rules = (from?: string, path = '/docs/:id') =>
			definePolicy({
				limix: 1,
				global: { unmatched: 'allow' },
				rest: {
					[path]: {
						GET: {
							relations: [
								{
									require: [
										[
											{
												relation: 'view',
												type: 'doc',
												...(from ? { from } : {}),
											},
										],
									],
								},
							],
						},
					},
				},
			});

		it('refuses a `param.<name>` the pattern does not capture, with its path', () => {
			try {
				compilePolicy(rules('param.docId'));
				throw new Error('expected a RulesError');
			} catch (error) {
				expect(error).toBeInstanceOf(RulesError);
				expect((error as RulesError).issues).toEqual([
					{
						path: "rest['/docs/:id'].GET.relations[0].require[0][0].from",
						message:
							'`param.docId` names no parameter of the pattern: it captures id',
					},
				]);
			}
		});

		it('refuses the default `param.id` on a pattern with no :id', () => {
			expect(() => compilePolicy(rules(undefined, '/docs'))).toThrow(
				RulesError,
			);
		});

		it('accepts a captured name, a wildcard and a group', () => {
			expect(() => compilePolicy(rules('param.id'))).not.toThrow();
			expect(() =>
				compilePolicy(rules('param.rest', '/files/*rest')),
			).not.toThrow();
			expect(() =>
				compilePolicy(rules('param.ext', '/files{.:ext}')),
			).not.toThrow();
		});
	});

	describe('usesRelations', () => {
		const relations = [{ require: [[{ relation: 'view', type: 'doc' }]] }];
		const compile = (rest: object, graphql?: object) =>
			compilePolicy(
				definePolicy({
					limix: 1,
					global: { unmatched: 'allow' },
					rest,
					...(graphql ? { graphql } : {}),
				} as never),
			);

		it('is false when no rule declares relations', () => {
			expect(compile({ '/a': { GET: { public: true } } }).usesRelations).toBe(
				false,
			);
		});

		it('is true for a REST rule with relations', () => {
			expect(compile({ '/a/:id': { GET: { relations } } }).usesRelations).toBe(
				true,
			);
		});

		it('is true for a GraphQL field with relations', () => {
			const policy = compile(
				{},
				{
					Query: {
						a: {
							relations: [{ require: [[{ relation: 'view', type: 'doc' }]] }],
						},
					},
				},
			);
			expect(policy.usesRelations).toBe(true);
		});
	});
});

describe('a compiled rule is deep-readonly', () => {
	it('refuses to edit a list, a rung or a term', () => {
		const policy = compilePolicy(
			parseRules({
				limix: 1,
				global: { unmatched: 'deny' },
				rest: {
					'/a/:id': {
						GET: {
							roles: [['admin']],
							relations: [{ require: [[{ relation: 'view', type: 'doc' }]] }],
						},
					},
				},
				graphql: { Query: { f: { permissions: [['p']] } } },
			}),
		);
		const route = policy.restRoutesByMethod.get('GET')?.[0];
		const entry = policy.graphql?.['Query']?.['f'];
		// @ts-expect-error a compiled list is readonly
		route?.rule.roles?.push(['x']);
		// @ts-expect-error a compiled rung's lists are readonly
		route?.rule.relations?.[0]?.require.push([]);
		// @ts-expect-error a compiled GraphQL rule's lists are readonly
		entry?.rule.permissions?.push(['x']);
		// @ts-expect-error a compiled term is readonly
		if (route?.rule.relations?.[0]) route.rule.relations[0].code = 'x';
	});
});

describe('compilePolicy: a flat key', () => {
	it('is refused with the nested spelling to write', () => {
		const rules = {
			limix: 1,
			global: { unmatched: 'deny' },
			rest: { 'POST /a': { public: true } },
			graphql: { 'Query.me': { public: true } },
		};
		expect(() => compilePolicy(rules as never)).toThrow(
			'`POST /a` is a definePolicy key; in a rules file write "/a": { POST: … }',
		);
		expect(() => compilePolicy(rules as never)).toThrow(
			'`Query.me` is a definePolicy key; in a rules file write Query: { me: … }',
		);
	});
});

describe('compilePolicy: a hand-built rung', () => {
	it('refuses a blank code, as the schema does', () => {
		for (const code of ['', '  ']) {
			const rules = {
				limix: 1,
				global: { unmatched: 'deny' },
				rest: {
					'/a': {
						GET: {
							authenticated: true,
							relations: [
								{ require: [[{ relation: 'view', type: 'doc' }]], code },
							],
						},
					},
				},
				graphql: {
					Query: {
						a: {
							authenticated: true,
							relations: [
								{ require: [[{ relation: 'view', type: 'doc' }]], code },
							],
						},
					},
				},
			};
			expect(() => compilePolicy(rules as never)).toThrow(
				/relations\[0\]\.code.*non-blank/s,
			);
		}
	});
});
