import { describe, expect, it } from 'bun:test';
import type { ConditionEntry } from '../rules';
import {
	anonymous,
	countingClaims,
	forbiddenClaims,
	policyOf,
	recordingChecker,
	user,
} from './evaluation.fixtures';
import { evaluateField } from './field';
import type { Decision } from './refusal';

const policy = policyOf(
	{
		global: { unmatched: 'deny' },
		graphql: {
			Query: {
				me: { authenticated: true },
				open: { public: true },
			},
			Mutation: {
				publish: { roles: [['editor'], ['admin']] },
				update: {
					permissions: [['notes:write']],
					when: ['notOnSunday'],
					relations: [
						{
							require: [[{ relation: 'edit', type: 'note' }]],
							onDeny: 'FORBIDDEN',
						},
					],
				},
				move: {
					relations: [
						{
							require: [
								[{ relation: 'edit', type: 'note', from: 'args.input.noteId' }],
							],
						},
					],
				},
			},
			User: {
				email: {
					relations: [
						{
							require: [
								[{ relation: 'view', type: 'user', from: 'source.id' }],
							],
						},
					],
				},
			},
		},
	},
	{ notOnSunday: ({ args }) => (args as { day?: string }).day !== 'sun' },
);

const status = (decision: Decision) =>
	decision.allow ? 200 : decision.refusal.status;

describe('the 401, 403, 404 ladder on a GraphQL field', () => {
	it('answers 401 to an anonymous caller', async () => {
		const decision = await evaluateField(policy, {
			type: 'Query',
			field: 'me',
			claims: anonymous,
		});
		expect(status(decision)).toBe(401);
	});

	it('lets an anonymous caller reach a public field', async () => {
		const decision = await evaluateField(policy, {
			type: 'Query',
			field: 'open',
			claims: anonymous,
		});
		expect(decision.allow).toBe(true);
	});

	it('answers 403 when the roles do not hold, and allows when one alternative does', async () => {
		const call = (roles: string[]) =>
			evaluateField(policy, {
				type: 'Mutation',
				field: 'publish',
				claims: user({ roles }),
			});
		expect(status(await call(['reader']))).toBe(403);
		expect(status(await call(['admin']))).toBe(200);
	});

	it('answers 403 when a condition fails, reading the args', async () => {
		const { checker } = recordingChecker();
		const call = (day: string) =>
			evaluateField(policy, {
				type: 'Mutation',
				field: 'update',
				claims: user({ scope: 'notes:write' }),
				args: { id: 'n1', day },
				relations: checker,
			});
		expect(status(await call('sun'))).toBe(403);
		expect(status(await call('mon'))).toBe(200);
	});

	it('answers a failed rung with its onDeny, reading args.id by default', async () => {
		const { checker, calls } = recordingChecker(() => false);
		const decision = await evaluateField(policy, {
			type: 'Mutation',
			field: 'update',
			claims: user({ scope: 'notes:write' }),
			args: { id: 'n1' },
			relations: checker,
		});
		expect(status(decision)).toBe(403);
		expect(calls).toHaveLength(1);
		expect(calls[0]?.[0]?.object).toEqual({ type: 'note', id: 'n1' });
	});

	it('answers 404 for a default rung, and reads an explicit args path', async () => {
		const { checker, calls } = recordingChecker(() => false);
		const decision = await evaluateField(policy, {
			type: 'Mutation',
			field: 'move',
			claims: user(),
			args: { input: { noteId: 'n2' } },
			relations: checker,
		});
		expect(status(decision)).toBe(404);
		expect(calls[0]?.[0]?.object.id).toBe('n2');
	});

	it('reads source. on a field of a returned type', async () => {
		const { checker, calls } = recordingChecker();
		await evaluateField(policy, {
			type: 'User',
			field: 'email',
			claims: user(),
			source: { id: 'u9' },
			relations: checker,
		});
		expect(calls[0]?.[0]?.object).toEqual({ type: 'user', id: 'u9' });
	});

	it('denies a missing id', async () => {
		const { checker, calls } = recordingChecker();
		const decision = await evaluateField(policy, {
			type: 'Mutation',
			field: 'move',
			claims: user(),
			args: {},
			relations: checker,
		});
		expect(status(decision)).toBe(404);
		expect(calls).toHaveLength(0);
	});
});

describe('unmatched fields', () => {
	it('refuses a root field no rule names under deny, 401 then 403', async () => {
		const call = (claims: typeof anonymous) =>
			evaluateField(policy, { type: 'Query', field: 'ghost', claims });
		expect(status(await call(anonymous))).toBe(401);
		expect(status(await call(user()))).toBe(403);
	});

	it('leaves a field of another type alone under deny', async () => {
		const decision = await evaluateField(policy, {
			type: 'Post',
			field: 'title',
			claims: anonymous,
		});
		expect(decision.allow).toBe(true);
	});

	it('does not read the prototype for a root field named constructor', async () => {
		const decision = await evaluateField(policy, {
			type: 'Query',
			field: 'constructor',
			claims: user(),
		});
		expect(status(decision)).toBe(403);
	});

	it('lets a root field through under allow', async () => {
		const open = policyOf({ global: { unmatched: 'allow' } });
		const decision = await evaluateField(open, {
			type: 'Query',
			field: 'x',
			claims: anonymous,
		});
		expect(decision.allow).toBe(true);
	});
});

describe('claims as a function', () => {
	const lazy = policyOf({
		global: { unmatched: 'deny' },
		graphql: {
			Query: { open: { public: true }, me: { authenticated: true } },
			Account: { email: { authenticated: true } },
		},
	});
	const open = policyOf({ global: { unmatched: 'allow' } });

	it('never calls it for a public rule', async () => {
		const probe = forbiddenClaims();
		const decision = await evaluateField(lazy, {
			type: 'Query',
			field: 'open',
			claims: probe.claims,
		});
		expect(decision.allow).toBe(true);
		expect(probe.reads).toBe(0);
	});

	it('calls it once for a rule that needs the caller', async () => {
		const probe = countingClaims();
		const decision = await evaluateField(lazy, {
			type: 'Query',
			field: 'me',
			claims: probe.claims,
		});
		expect(decision.allow).toBe(true);
		expect(probe.reads).toBe(1);
	});

	it('never reads it for an unmatched root under `unmatched: allow`', async () => {
		const probe = forbiddenClaims();
		const decision = await evaluateField(open, {
			type: 'Query',
			field: 'x',
			claims: probe.claims,
		});
		expect(decision.allow).toBe(true);
		expect(probe.reads).toBe(0);
	});

	it('reads it once for an unmatched root under `deny`', async () => {
		const probe = countingClaims(() => anonymous);
		const decision = await evaluateField(lazy, {
			type: 'Query',
			field: 'x',
			claims: probe.claims,
		});
		expect(decision.allow).toBe(false);
		expect(probe.reads).toBe(1);
	});

	it('never reads it for an unmatched non-root field, which falls under no `deny`', async () => {
		const probe = forbiddenClaims();
		const decision = await evaluateField(lazy, {
			type: 'Account',
			field: 'name',
			claims: probe.claims,
		});
		expect(decision.allow).toBe(true);
		expect(probe.reads).toBe(0);
	});
});

describe('when: a refusal code per condition', () => {
	const ask = async (gate: ConditionEntry) => {
		const gated = policyOf(
			{
				global: { unmatched: 'deny' },
				graphql: { Query: { a: { when: ['gate'] } } },
			},
			{ gate },
		);
		return evaluateField(gated, {
			type: 'Query',
			field: 'a',
			claims: user(),
		});
	};
	const refusalOf = (decision: Decision) => {
		if (decision.allow) throw new Error('expected a refusal');
		return decision.refusal;
	};

	it('answers 403 with the condition code and its name in params', async () => {
		const refusal = refusalOf(
			await ask({ check: () => false, code: 'auth.errors.email-unverified' }),
		);
		expect(refusal.status).toBe(403);
		expect(refusal.code).toBe('auth.errors.email-unverified');
		expect(refusal.params).toEqual({ condition: 'gate' });
	});

	it('answers auth.errors.forbidden with the name for an uncoded condition', async () => {
		for (const gate of [() => false, { check: () => false }]) {
			const refusal = refusalOf(await ask(gate));
			expect(refusal.status).toBe(403);
			expect(refusal.code).toBe('auth.errors.forbidden');
			expect(refusal.params).toEqual({ condition: 'gate' });
		}
	});

	it('gives a throwing coded condition its code, and refuses a non-true answer', async () => {
		const thrown = refusalOf(
			await ask({
				check: () => {
					throw new Error('boom');
				},
				code: 'auth.errors.x',
			}),
		);
		expect(thrown.code).toBe('auth.errors.x');
		expect(thrown.status).toBe(403);
		const yes = refusalOf(
			await ask({ check: (() => 'yes') as never, code: 'auth.errors.x' }),
		);
		expect(yes.status).toBe(403);
	});

	it('allows when a coded condition passes', async () => {
		expect(
			(await ask({ check: () => true, code: 'auth.errors.x' })).allow,
		).toBe(true);
	});
});
