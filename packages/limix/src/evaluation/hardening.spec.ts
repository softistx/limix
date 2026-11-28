import { describe, expect, it } from 'bun:test';
import {
	anonymous,
	policyOf,
	recordingChecker,
	user,
} from './evaluation.fixtures';
import { evaluateField } from './field';
import { noPolicy } from './held';
import type { Decision } from './refusal';
import type { RelationChecker } from './relations';
import { evaluateRest } from './rest';

const refusalOf = (decision: Decision) => {
	if (decision.allow) throw new Error('expected a refusal');
	return decision.refusal;
};

const relations = [{ require: [[{ relation: 'view', type: 'doc' }]] }];

describe('info', () => {
	it('reaches a REST condition', async () => {
		const seen: unknown[] = [];
		const policy = policyOf(
			{
				global: { unmatched: 'deny' },
				rest: { '/a': { GET: { when: ['spy'] } } },
			},
			{
				spy: ({ info }) => {
					seen.push(info);
					return true;
				},
			},
		);
		const info = { requestId: 'r1' };
		await evaluateRest(policy, {
			method: 'GET',
			path: '/a',
			claims: user(),
			info,
		});
		expect(seen).toEqual([info]);
	});

	it('reaches a GraphQL condition', async () => {
		const seen: unknown[] = [];
		const policy = policyOf(
			{
				global: { unmatched: 'deny' },
				graphql: { Query: { a: { when: ['spy'] } } },
			},
			{
				spy: ({ info }) => {
					seen.push(info);
					return true;
				},
			},
		);
		const info = { fieldName: 'a' };
		await evaluateField(policy, {
			type: 'Query',
			field: 'a',
			claims: user(),
			info,
		});
		expect(seen).toEqual([info]);
	});
});

describe('a `when` condition', () => {
	it('denies when it returns something truthy that is not true', async () => {
		for (const value of [1, 'yes']) {
			const policy = policyOf(
				{
					global: { unmatched: 'deny' },
					rest: { '/a': { GET: { when: ['loose'] } } },
				},
				{ loose: (() => value) as never },
			);
			const decision = await evaluateRest(policy, {
				method: 'GET',
				path: '/a',
				claims: user(),
			});
			expect(refusalOf(decision).status).toBe(403);
		}
	});
});

describe('a RelationChecker that throws', () => {
	it('propagates the error instead of answering', async () => {
		const policy = policyOf({
			global: { unmatched: 'deny' },
			rest: { '/docs/:id': { GET: { relations } } },
		});
		const checker: RelationChecker = {
			check: async () => {
				throw new Error('janus is down');
			},
		};
		await expect(
			evaluateRest(policy, {
				method: 'GET',
				path: '/docs/1',
				claims: user(),
				relations: checker,
			}),
		).rejects.toThrow('janus is down');
	});
});

describe('HEAD', () => {
	it('is refused by its own rule while GET allows', async () => {
		const policy = policyOf({
			global: { unmatched: 'allow' },
			rest: {
				'/a': { GET: { public: true }, HEAD: { roles: [['admin']] } },
			},
		});
		const call = (method: string) =>
			evaluateRest(policy, { method, path: '/a', claims: user() });
		expect((await call('GET')).allow).toBe(true);
		expect(refusalOf(await call('HEAD')).status).toBe(403);
	});
});

describe('route and path together', () => {
	const policy = policyOf({
		global: { unmatched: 'allow' },
		rest: { '/docs/:id': { GET: { roles: [['admin']] } } },
	});

	it('matches `path` when `route` is not spelled as in the rules file', async () => {
		const decision = await evaluateRest(policy, {
			method: 'GET',
			route: '/docs/{id}',
			path: '/docs/1',
			claims: user(),
		});
		expect(refusalOf(decision).status).toBe(403);
	});

	it('is unmatched, and open, when neither matches', async () => {
		const decision = await evaluateRest(policy, {
			method: 'GET',
			route: '/other/{id}',
			path: '/other/1',
			claims: user(),
		});
		expect(decision.allow).toBe(true);
	});
});

describe('GraphQL roots', () => {
	const policy = policyOf({
		global: { unmatched: 'deny' },
		graphql: { Query: { a: { public: true } } },
	});

	it('applies `unmatched` to a renamed root when `root` says so', async () => {
		const call = (root?: boolean) =>
			evaluateField(policy, {
				type: 'RootQuery',
				field: 'b',
				claims: user(),
				...(root === undefined ? {} : { root }),
			});
		expect(refusalOf(await call(true)).status).toBe(403);
		expect((await call()).allow).toBe(true);
	});

	it('treats a type named Query as a root by default', async () => {
		const decision = await evaluateField(policy, {
			type: 'Query',
			field: 'b',
			claims: user(),
		});
		expect(refusalOf(decision).status).toBe(403);
	});
});

describe('a caller with no subject on a relations rule', () => {
	const policy = policyOf({
		global: { unmatched: 'deny' },
		rest: { '/docs/:id': { GET: { relations } } },
	});

	it('never asks the checker about a malformed subject', async () => {
		for (const subject of [
			'u1',
			{ type: 'user' },
			{ type: '', id: 'u1' },
			{ type: 'user', id: 7 },
		]) {
			const { checker, calls } = recordingChecker();
			const decision = await evaluateRest(policy, {
				method: 'GET',
				path: '/docs/1',
				claims: { authenticated: true, subject: subject as never },
				relations: checker,
			});
			expect(refusalOf(decision).params).toEqual({ reason: 'no-subject' });
			expect(calls).toHaveLength(0);
		}
	});

	it('is forbidden, with the reason', async () => {
		const { checker, calls } = recordingChecker();
		const decision = await evaluateRest(policy, {
			method: 'GET',
			path: '/docs/1',
			claims: { authenticated: true },
			relations: checker,
		});
		const refusal = refusalOf(decision);
		expect(refusal.status).toBe(403);
		expect(refusal.code).toBe('auth.errors.forbidden');
		expect(refusal.params).toEqual({ reason: 'no-subject' });
		expect(calls).toHaveLength(0);
	});

	it('stays 401 when anonymous', async () => {
		const decision = await evaluateRest(policy, {
			method: 'GET',
			path: '/docs/1',
			claims: anonymous,
			relations: recordingChecker().checker,
		});
		expect(refusalOf(decision).status).toBe(401);
	});
});

describe('noPolicy', () => {
	it('builds a fresh explanation and refusal on every call', () => {
		const first = noPolicy();
		first.steps.push({ kind: 'source', label: 'mutated', passed: true });
		if (first.decision.allow) throw new Error('expected a refusal');
		(first.decision.refusal.params as Record<string, unknown>)['reason'] =
			'changed';
		const next = noPolicy();
		expect(next.steps).toHaveLength(1);
		expect(refusalOf(next.decision).params).toEqual({ reason: 'no-policy' });
		expect(next.decision).not.toBe(first.decision);
	});
});

describe('the public shortcut', () => {
	// `compilePolicy` refuses `public` beside another term: forge what it refuses.
	const compiled = policyOf(
		{
			global: { unmatched: 'deny' },
			rest: { '/a': { GET: { roles: [['admin']] } } },
			graphql: { Query: { a: { roles: [['admin']] } } },
		},
		{ c: ({ claims }) => claims['authenticated'] === true },
	);
	const forge = (rule: object) => {
		const route = compiled.restRoutesByMethod.get('GET')?.[0];
		const entry = compiled.graphql?.['Query']?.['a'];
		if (!route || !entry) throw new Error('expected a route and an entry');
		return {
			...compiled,
			restRoutesByMethod: new Map([['GET', [{ ...route, rule }]]]),
			graphql: { Query: { a: { ...entry, rule } } },
		} as never;
	};
	const { checker } = recordingChecker();
	const cases: [string, object][] = [
		['roles', { public: true, roles: [['admin']] }],
		['permissions', { public: true, permissions: [['x']] }],
		['when', { public: true, when: ['c'] }],
		[
			'relations',
			{
				public: true,
				relations: [{ require: [[{ relation: 'view', type: 'doc' }]] }],
			},
		],
		['an empty roles list', { public: true, roles: [] }],
	];

	for (const [name, rule] of cases) {
		it(`still reads the claims and refuses an anonymous caller for public beside ${name}, on REST and GraphQL`, async () => {
			const forged = forge(rule);
			let reads = 0;
			const claims = () => {
				reads++;
				return anonymous;
			};
			const rest = await evaluateRest(forged, {
				method: 'GET',
				path: '/a',
				claims,
				relations: checker,
			});
			expect(rest.allow).toBe(false);
			expect(reads).toBe(1);
			const field = await evaluateField(forged, {
				type: 'Query',
				field: 'a',
				claims,
				relations: checker,
			});
			expect(field.allow).toBe(false);
			expect(reads).toBe(2);
		});
	}

	it('refuses everyone for public beside an empty roles list', async () => {
		const forged = forge({ public: true, roles: [] });
		for (const claims of [user(), user({ roles: ['admin'] })]) {
			const decision = await evaluateRest(forged, {
				method: 'GET',
				path: '/a',
				claims,
			});
			expect(decision.allow).toBe(false);
		}
	});

	it('still lets the caller who holds the role through', async () => {
		const forged = forge({ public: true, roles: [['admin']] });
		const decision = await evaluateRest(forged, {
			method: 'GET',
			path: '/a',
			claims: () => user({ roles: ['admin'] }),
		});
		expect(decision.allow).toBe(true);
	});
});

describe('a hand-built term with a malformed constant', () => {
	const compiled = policyOf({
		global: { unmatched: 'deny' },
		rest: { '/a/:id': { GET: { relations } } },
		graphql: { Query: { a: { relations } } },
	});
	const forge = (term: object) => {
		const route = compiled.restRoutesByMethod.get('GET')?.[0];
		const entry = compiled.graphql?.['Query']?.['a'];
		if (!route || !entry) throw new Error('expected a route and an entry');
		const rule = { relations: [{ require: [[term]] }] };
		return {
			...compiled,
			restRoutesByMethod: new Map([['GET', [{ ...route, rule }]]]),
			graphql: { Query: { a: { ...entry, rule } } },
		} as never;
	};

	const terms: object[] = [
		...['', '  ', 1, null, ['main']].map((value) => ({ const: value })),
		{ const: 'main', from: 'param.id' },
		{ const: 'main', from: 'args.id' },
	];
	for (const extra of terms) {
		it(`sends no query and refuses for ${JSON.stringify(extra)}, never falling back to the request`, async () => {
			const forged = forge({ relation: 'view', type: 'doc', ...extra });
			const { checker, calls } = recordingChecker();
			const rest = await evaluateRest(forged, {
				method: 'GET',
				path: '/a/n1',
				claims: user(),
				request: { params: { id: 'n1' } },
				relations: checker,
			});
			const field = await evaluateField(forged, {
				type: 'Query',
				field: 'a',
				claims: user(),
				args: { id: 'n1' },
				relations: checker,
			});
			expect(rest.allow).toBe(false);
			expect(field.allow).toBe(false);
			expect(calls).toHaveLength(0);
		});
	}
});

describe('a hand-built policy with an unknown unmatched value', () => {
	const compiled = policyOf({ global: { unmatched: 'allow' } });
	const forged = {
		...compiled,
		global: { ...compiled.global, unmatched: 'bogus' },
	} as never;

	it('refuses a REST call no rule names, rather than letting it through', async () => {
		const decision = await evaluateRest(forged, {
			method: 'GET',
			path: '/nothing',
			claims: user(),
		});
		expect(decision.allow).toBe(false);
	});

	it('refuses a root field no rule names, and leaves a nested one to its parent', async () => {
		const root = await evaluateField(forged, {
			type: 'Query',
			field: 'nothing',
			claims: anonymous,
		});
		expect(root.allow).toBe(false);
		const nested = await evaluateField(forged, {
			type: 'Note',
			field: 'body',
			claims: anonymous,
		});
		expect(nested.allow).toBe(true);
	});
});
