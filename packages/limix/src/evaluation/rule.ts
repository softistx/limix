import type { CompiledCondition } from '../rules/compile/types';
import type { Claims } from './claims';
import { whenStep } from './conditions';
import { dnfStep, floorStep, heldPermissions, holdsRole } from './permit';
import {
	ALLOW,
	CODE_FORBIDDEN,
	type Decision,
	forbidden,
	LimixRefusal,
	refuse,
	unauthenticated,
} from './refusal';
import { type RuleEnv, type Rung, runRungs } from './rungs';
import type { Step } from './steps';

/** The terms both a REST rule and a GraphQL field rule carry (`authenticated` is the default floor, not a term of its own). */
interface RuleTerms {
	public?: boolean | null | undefined;
	roles?: readonly (readonly string[])[] | null | undefined;
	permissions?: readonly (readonly string[])[] | null | undefined;
	when?: readonly string[] | null | undefined;
	relations?: readonly Rung[] | undefined;
}

/**
 * Whether a rule is `public` and nothing else: it never refuses and never reads
 * the caller. `public` beside any other term (the compiler refuses that, a
 * hand-built policy may not) is not open: `roles: []` refuses everyone, and a
 * rule that only asks `authenticated` is not `public` at all. The one predicate
 * the evaluators and the consumers that skip a rule they know cannot refuse
 * (a non-null check, a `@needs` comparison) share.
 */
export function opensToAll(rule: RuleTerms | undefined): boolean {
	return (
		rule?.public === true &&
		!rule.roles &&
		!rule.permissions &&
		!rule.when?.length &&
		!rule.relations?.length
	);
}

/**
 * The ladder of one matched rule, cheapest first: sign-in (401), roles,
 * permissions and `when` (403, or the refusal a condition threw), then the
 * relation rungs (their own answer).
 * Every stage is pushed on `steps`, so `explain` and the evaluators walk the
 * same code. A relation rung is the only stage that leaves the process.
 */
export async function applyRule(
	rule: RuleTerms,
	conditions: readonly CompiledCondition[],
	read: () => Promise<Claims>,
	envOf: (claims: Claims) => RuleEnv,
	steps: Step[],
): Promise<Decision> {
	// A rule that is `public` and nothing else never looks at the caller, so the
	// claims are not read for it. Any other term, `public` beside it included
	// (the compiler refuses that, a hand-built policy may not), reads them, and
	// so does `authenticated`, which is not `public`.
	if (opensToAll(rule)) {
		steps.push({
			kind: 'floor',
			label: 'public: no sign-in needed',
			passed: true,
		});
		return ALLOW;
	}
	const env = envOf(await read());
	const floor = floorStep(rule, env.claims);
	steps.push(floor);
	if (!floor.passed) return unauthenticated();
	if (rule.roles) {
		const step = dnfStep('roles', rule.roles, holdsRole(env.claims));
		steps.push(step);
		if (!step.passed) return forbidden();
	}
	if (rule.permissions) {
		const step = dnfStep(
			'permissions',
			rule.permissions,
			heldPermissions(env.claims),
		);
		steps.push(step);
		if (!step.passed) return forbidden();
	}
	if (rule.when?.length) {
		const { step, failed } = await whenStep(rule.when, conditions, env.context);
		steps.push(step);
		if (failed) {
			const thrown = failed.refusal;
			return refuse(
				thrown
					? new LimixRefusal(thrown.code, thrown.status, thrown.params)
					: new LimixRefusal(failed.code ?? CODE_FORBIDDEN, 403, {
							condition: failed.name,
						}),
			);
		}
	}
	if (rule.relations?.length) return runRungs(rule.relations, env, steps);
	return ALLOW;
}
