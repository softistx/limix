import type { RulesIssue } from '../error';
import {
	CODE_BLANK_HINT,
	CONST_AND_FROM_HINT,
	CONST_EMPTY_HINT,
	nonBlank,
} from '../hints';
import { DEFAULT_FROM } from '../terms';
import type { GraphqlRule, RelationTerm, RestRule } from '../types';

type Rule = RestRule | GraphqlRule;
type Term = RelationTerm;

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
 * a `const` is a non-blank string; a rung's `code` is non-blank too. The schema says so too; a policy built by
 * hand skips the schema, so the compiler checks again.
 */
export function checkTerms(
	rule: Rule,
	where: string,
	issues: RulesIssue[],
): void {
	for (const [rungIndex, rung] of (rule.relations ?? []).entries()) {
		if (rung.code !== undefined && !nonBlank(rung.code)) {
			issues.push({
				path: `${where}.relations[${rungIndex}].code`,
				message: CODE_BLANK_HINT,
			});
		}
	}
	eachTerm(rule, where, (term, path) => {
		if (term.const === undefined) return;
		if (!nonBlank(term.const)) {
			issues.push({ path: `${path}.const`, message: CONST_EMPTY_HINT });
		} else if (term.from !== undefined) {
			issues.push({ path: `${path}.const`, message: CONST_AND_FROM_HINT });
		}
	});
}
