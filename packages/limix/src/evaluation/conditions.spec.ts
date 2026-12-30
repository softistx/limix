import { describe, expect, it } from 'bun:test';
import type { ConditionEntry } from '../rules';
import { policyOf, recordingChecker, user } from './evaluation.fixtures';
import { explain } from './explain';
import { evaluateField } from './field';
import { LimixRefusal } from './refusal';
import { evaluateRest } from './rest';

const DOWN = 'auth.errors.unavailable';

/** A `when` check that throws `thrown`. */
const throwing = (thrown: unknown) => () => {
	throw thrown;
};

const down = () => ({ code: DOWN, status: 503, params: { store: 'plans' } });

/** One rule, REST and GraphQL, that asks `when` and whatever `terms` add. */
function gated(
	conditions: Record<string, ConditionEntry>,
	terms: Record<string, unknown> = {},
) {
	const rule = {
		authenticated: true,
		when: Object.keys(conditions),
		...terms,
	};
	return policyOf(
		{
			global: { unmatched: 'deny' },
			rest: { '/a': { GET: rule } },
			graphql: { Query: { a: rule } },
		},
		conditions,
	);
}

const get = (claims = user()) =>
	({ method: 'GET', path: '/a', claims }) as const;

const refusalOf = async (policy: ReturnType<typeof gated>, claims = user()) => {
	const decision = await evaluateRest(policy, get(claims));
	if (decision.allow) throw new Error('expected a refusal');
	const { code, status, params } = decision.refusal;
	return { code, status, params };
};

const forbiddenBy = (condition: string) => ({
	code: 'auth.errors.forbidden',
	status: 403,
	params: { condition },
});

describe('a when condition that throws', () => {
	it('answers the refusal it throws, on REST and GraphQL', async () => {
		const policy = gated({ plan: throwing(down()) });
		const expected = { code: DOWN, status: 503, params: { store: 'plans' } };
		expect(await refusalOf(policy)).toEqual(expected);
		const field = await evaluateField(policy, {
			type: 'Query',
			field: 'a',
			claims: user(),
		});
		if (field.allow) throw new Error('expected a refusal');
		expect(field.refusal).toBeInstanceOf(LimixRefusal);
		expect(field.refusal).toMatchObject(expected);
	});

	// `params` is read after the throw: copied at once, or the throw escapes then.
	it.each([
		[
			'a getter',
			{
				get store(): string {
					throw new Error('params read');
				},
			},
		],
		[
			'a proxy',
			new Proxy(
				{},
				{
					ownKeys: () => {
						throw new Error('params read');
					},
				},
			),
		],
	])('keeps the 403 when %s in `params` throws', async (_, params) => {
		const policy = gated({
			plan: throwing({ code: DOWN, status: 503, params }),
		});
		expect(await refusalOf(policy)).toEqual(forbiddenBy('plan'));
	});

	it('does the same for an async condition that rejects', async () => {
		const policy = gated({
			plan: () =>
				Promise.reject(
					new LimixRefusal('tenancy.errors.unavailable', 503, { a: 1 }),
				),
		});
		expect(await refusalOf(policy)).toEqual({
			code: 'tenancy.errors.unavailable',
			status: 503,
			params: { a: 1 },
		});
	});

	it('passes nothing of the error but its code, status and params', async () => {
		const error = Object.assign(new Error('store at 10.0.0.1 is down'), {
			code: DOWN,
			status: 503,
			secret: 'x',
		});
		const decision = await evaluateRest(
			gated({ plan: throwing(error) }),
			get(),
		);
		if (decision.allow) throw new Error('expected a refusal');
		expect(decision.refusal.message).toBe(DOWN);
		expect(decision.refusal.params).toEqual({});
		expect(JSON.stringify(decision.refusal)).not.toContain('10.0.0.1');
		expect(decision.refusal).not.toHaveProperty('secret');
		expect(decision.refusal.cause).toBeUndefined();
	});

	it('answers its refusal rather than the registered code', async () => {
		const coded = (check: () => boolean) =>
			gated({ plan: { check, code: 'auth.errors.no-plan' } });
		expect((await refusalOf(coded(throwing(down())))).code).toBe(DOWN);
		expect((await refusalOf(coded(throwing(new Error('x'))))).code).toBe(
			'auth.errors.no-plan',
		);
	});

	it.each([
		['a plain Error', new Error('boom')],
		['a string', DOWN],
		['nothing', undefined],
		['null', null],
		['no code', { status: 503 }],
		['a code outside the prefixes', { code: 'db.errors.x', status: 503 }],
		['a status that is a string', { code: DOWN, status: '503' }],
		['no status', { code: DOWN }],
		['a 2xx status', { code: DOWN, status: 200 }],
		['a 3xx status', { code: DOWN, status: 302 }],
		['a status under 400', { code: DOWN, status: 399 }],
		['a status over 599', { code: DOWN, status: 600 }],
		['a status that is not an integer', { code: DOWN, status: 503.5 }],
		['NaN', { code: DOWN, status: Number.NaN }],
		[
			'a getter that throws',
			{
				get code(): string {
					throw new Error('no');
				},
				status: 503,
			},
		],
	])('keeps the 403 for %s', async (_what, thrown) => {
		expect(await refusalOf(gated({ plan: throwing(thrown) }))).toEqual(
			forbiddenBy('plan'),
		);
	});

	it('stops the list at it: a later condition is not run and cannot pass the rule', async () => {
		let later = 0;
		const passes = () => {
			later++;
			return true;
		};
		for (const thrown of [down(), new Error('boom')]) {
			const decision = await evaluateRest(
				gated({ first: throwing(thrown), passes }),
				get(),
			);
			expect(decision.allow).toBe(false);
		}
		expect(later).toBe(0);
	});

	it('is not reached once an earlier condition has refused', async () => {
		const policy = gated({ no: () => false, plan: throwing(down()) });
		expect(await refusalOf(policy)).toEqual(forbiddenBy('no'));
	});

	it('is reported only when nothing earlier refused the caller', async () => {
		let asked = 0;
		const plan = () => {
			asked++;
			throw down();
		};
		const policy = gated(
			{ plan },
			{ roles: [['editor']], permissions: [['a:read']] },
		);
		const status = async (claims: ReturnType<typeof user>) =>
			(await refusalOf(policy, claims)).status;
		expect(await status({ authenticated: false })).toBe(401);
		expect(await status(user({ scope: 'a:read' }))).toBe(403);
		expect(await status(user({ roles: ['editor'] }))).toBe(403);
		expect(asked).toBe(0);
		expect(await status(user({ roles: ['editor'], scope: 'a:read' }))).toBe(
			503,
		);
		expect(asked).toBe(1);
	});

	it('answers before the relations are asked', async () => {
		const policy = gated(
			{ plan: throwing(down()) },
			{
				relations: [
					{ require: [[{ relation: 'view', type: 'note', const: 'n1' }]] },
				],
			},
		);
		const { checker, calls } = recordingChecker();
		const decision = await evaluateRest(policy, {
			...get(),
			relations: checker,
		});
		expect(decision.allow).toBe(false);
		expect(calls).toEqual([]);
	});

	it('is still the condition explain names', async () => {
		const result = await explain(
			gated({ plan: throwing(new LimixRefusal(DOWN, 503)) }),
			get(),
		);
		expect(result.decision.allow).toBe(false);
		expect(result.steps.at(-1)).toMatchObject({
			kind: 'when',
			passed: false,
			terms: [{ label: 'plan', passed: false, note: `threw: ${DOWN}` }],
		});
	});
});
