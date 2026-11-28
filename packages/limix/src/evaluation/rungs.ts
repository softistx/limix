import type { ConditionContext } from '../rules';
import {
	CONST_AND_FROM_NOTE,
	CONST_EMPTY_NOTE,
	nonBlank,
} from '../rules/hints';
import type { Claims, Subject } from './claims';
import { readIds } from './ids';
import {
	ALLOW,
	type Decision,
	denied,
	forbidden,
	unavailable,
} from './refusal';
import type { RelationChecker, RelationQuery } from './relations';
import type { Step, TermStep } from './steps';

interface Term {
	relation: string;
	type: string;
	from?: string | undefined;
	const?: string | undefined;
}

export interface Rung {
	require: readonly (readonly Term[])[];
	onDeny?: 'NOT_FOUND' | 'FORBIDDEN' | undefined;
	code?: string | undefined;
}

/** What a rule is evaluated against: the caller, the roots ids are read from, the port. */
export interface RuleEnv {
	claims: Claims;
	relations: RelationChecker | undefined;
	/** `param`/`query`/`json` for REST, `args`/`source` for GraphQL. */
	roots: Readonly<Record<string, unknown>>;
	defaultFrom: string;
	context: ConditionContext;
}

/** Rungs in declaration order; the first that fails denies with its own answer. */
export async function runRungs(
	rungs: readonly Rung[],
	env: RuleEnv,
	steps: Step[],
): Promise<Decision> {
	const { relations, claims } = env;
	if (!relations) {
		steps.push({
			kind: 'relations',
			label: 'the rule declares relations but no RelationChecker was supplied',
			passed: false,
		});
		return unavailable('no-relation-checker');
	}
	if (!isSubject(claims.subject)) {
		steps.push({
			kind: 'relations',
			label: 'the caller has no subject to ask the relations about',
			passed: false,
		});
		return forbidden('no-subject');
	}
	for (const [index, rung] of rungs.entries()) {
		const result = await runRung(rung, index, claims.subject, relations, env);
		steps.push(result.step);
		if (!result.passed) return denied(rung.onDeny ?? 'NOT_FOUND', rung.code);
	}
	return ALLOW;
}

interface Planned {
	term: Term;
	from: string;
	count: number;
	start: number;
}

/**
 * The object ids one term asks about. A constant never reads the request. A
 * malformed one, or one beside a `from` (a policy built by hand), names no
 * object: the term fails, it never falls back to the request and never lets one
 * key win.
 */
function idsOf(term: Term, from: string, roots: RuleEnv['roots']): string[] {
	if (term.const === undefined) return readIds(roots, from);
	return term.from === undefined && nonBlank(term.const) ? [term.const] : [];
}

/** Plans every term of a rung, pushing its queries onto `queries`. */
function planTerms(
	rung: Rung,
	subject: Subject,
	env: RuleEnv,
	queries: RelationQuery[],
): Planned[][] {
	return rung.require.map((alternative) =>
		alternative.map((term) => {
			const from = term.from ?? env.defaultFrom;
			const ids = idsOf(term, from, env.roots);
			const start = queries.length;
			for (const id of ids) {
				queries.push({
					subject,
					relation: term.relation,
					object: { type: term.type, id },
				});
			}
			return { term, from, count: ids.length, start };
		}),
	);
}

/** The note on a term that asked about no object. */
function noObjectNote({ term, from }: Planned): string {
	if (term.const === undefined) return `\`${from}\` resolved no object id`;
	return term.from === undefined ? CONST_EMPTY_NOTE : CONST_AND_FROM_NOTE;
}

/** Reads the checker's answers back onto the planned terms, one step each. */
function termSteps(
	alternatives: readonly (readonly Planned[])[],
	answers: readonly unknown[],
): TermStep[][] {
	return alternatives.map((alternative, alt) =>
		alternative.map((planned) => {
			const { term, from, count, start } = planned;
			return {
				label:
					term.const !== undefined
						? `${term.relation} on ${term.type} "${term.const}" (const)`
						: `${term.relation} on ${term.type} from ${from}`,
				passed:
					count > 0 &&
					answers
						.slice(start, start + count)
						.every((answer) => answer === true),
				alternative: alt,
				note: count === 0 ? noObjectNote(planned) : undefined,
			};
		}),
	);
}

/** One rung: every query of every term goes to the checker in a single call. */
async function runRung(
	rung: Rung,
	index: number,
	subject: Subject,
	checker: RelationChecker,
	env: RuleEnv,
): Promise<{ passed: boolean; step: Step }> {
	const queries: RelationQuery[] = [];
	const alternatives = planTerms(rung, subject, env, queries);
	const answers = queries.length > 0 ? await checker.check(queries) : [];
	if (!Array.isArray(answers) || answers.length !== queries.length) {
		throw new Error(
			`limix: the RelationChecker answered ${Array.isArray(answers) ? answers.length : 'nothing'} for ${queries.length} queries; it must return one boolean per query, in order`,
		);
	}
	const terms = termSteps(alternatives, answers);
	const passed = terms.some(
		(alternative) =>
			alternative.length > 0 && alternative.every((term) => term.passed),
	);
	return {
		passed,
		step: {
			kind: 'relations',
			label: `rung ${index + 1}, answered ${rung.onDeny ?? 'NOT_FOUND'} when it fails`,
			passed,
			rung: index,
			terms: terms.flat(),
		},
	};
}

/** A subject the checker can be asked about: non-empty string `type` and `id`. */
function isSubject(value: unknown): value is Subject {
	if (typeof value !== 'object' || value === null) return false;
	const { type, id } = value as { type?: unknown; id?: unknown };
	return (
		typeof type === 'string' &&
		type !== '' &&
		typeof id === 'string' &&
		id !== ''
	);
}
