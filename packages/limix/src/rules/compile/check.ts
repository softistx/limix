import type { RulesIssue } from '../error';
import { CONST_AND_FROM_HINT, CONST_EMPTY_HINT } from '../hints';
import { DEFAULT_FROM } from '../terms';
import type { GraphqlRule, RelationTerm, RestRule } from '../types';
import type { Condition } from './types';

type Rule = RestRule | GraphqlRule;
type Term = RelationTerm;

/** Resolves `when` names to conditions, recording the unknown ones. */
export function resolveConditions(
	rule: Rule,
	where: string,
	registry: Readonly<Record<string, Condition>>,
	issues: RulesIssue[],
): Condition[] {
	const resolved: Condition[] = [];
	for (const [index, name] of (rule.when ?? []).entries()) {
		const condition = Object.hasOwn(registry, name)
			? registry[name]
			: undefined;
		if (condition) resolved.push(condition);
		else {
			const known = Object.keys(registry);
			issues.push({
				path: `${where}.when[${index}]`,
				message: `unknown condition \`${name}\`: registered ${known.length ? known.join(', ') : 'none'}`,
			});
		}
	}
	return resolved;
}

/** The contradictions a single rule can carry. */
export function checkContradictions(
	rule: Rule,
	where: string,
	issues: RulesIssue[],
): void {
	if (rule.authenticated && rule.public) {
		issues.push({
			path: where,
			message:
				'`authenticated` and `public` are contradictory: a rule either requires a signed-in caller or admits anonymous ones',
		});
	}
	if (rule.public && rule.relations?.length) {
		issues.push({
			path: where,
			message:
				'`public` and `relations` are contradictory: a relation check asks what the caller may do to an object, and a public rule admits callers there is nothing to ask about',
		});
	}
	if (rule.public) {
		for (const key of ['roles', 'permissions', 'when'] as const) {
			if (rule[key]?.length) {
				issues.push({
					path: where,
					message: `\`public\` and \`${key}\` are contradictory: a public rule admits every caller, and \`${key}\` would narrow who may reach it`,
				});
			}
		}
	}
}

/** True when the rule declares at least one relation rung. */
export function usesRelations(rule: {
	readonly relations?: readonly unknown[] | undefined;
}): boolean {
	return Boolean(rule.relations?.length);
}

/** Calls `visit` with every relation term of a rule and the path of its rung, alternative and term. */
function eachTerm(
	rule: Rule,
	where: string,
	visit: (term: Term, path: string) => void,
): void {
	for (const [rungIndex, rung] of (rule.relations ?? []).entries()) {
		for (const [altIndex, alternative] of rung.require.entries()) {
			for (const [termIndex, term] of alternative.entries()) {
				visit(
					term,
					`${where}.relations[${rungIndex}].require[${altIndex}][${termIndex}]`,
				);
			}
		}
	}
}

/** A REST relation term reading `param.<name>` must name a parameter of its pattern. */
export function checkParams(
	rule: Rule,
	where: string,
	names: ReadonlySet<string>,
	issues: RulesIssue[],
): void {
	eachTerm(rule, where, (term, path) => {
		if (term.const !== undefined) return;
		const from = term.from ?? DEFAULT_FROM.rest;
		if (!from.startsWith('param.')) return;
		const name = from.split('.')[1] ?? '';
		if (names.has(name)) return;
		issues.push({
			path: `${path}.from`,
			message: `\`${from}\` names no parameter of the pattern: it captures ${names.size ? [...names].join(', ') : 'none'}`,
		});
	});
}

/**
 * A relation term names its object id by `const` or by `from`, never both, and
 * a `const` is a non-blank string. The schema says so too; a policy built by
 * hand skips the schema, so the compiler checks again.
 */
export function checkTerms(
	rule: Rule,
	where: string,
	issues: RulesIssue[],
): void {
	eachTerm(rule, where, (term, path) => {
		if (term.const === undefined) return;
		if (typeof term.const !== 'string' || !/\S/.test(term.const)) {
			issues.push({ path: `${path}.const`, message: CONST_EMPTY_HINT });
		} else if (term.from !== undefined) {
			issues.push({ path: `${path}.const`, message: CONST_AND_FROM_HINT });
		}
	});
}
