import type { RulesIssue } from '../error';
import {
	CODE_BLANK_HINT,
	CONST_AND_FROM_HINT,
	CONST_EMPTY_HINT,
	nonBlank,
} from '../hints';
import { DEFAULT_FROM } from '../terms';
import type { GraphqlRule, RelationTerm, RestRule } from '../types';
import type { CompiledCondition, Condition, ConditionEntry } from './types';

type Rule = RestRule | GraphqlRule;
type Term = RelationTerm;

/** The registry once checked: a malformed entry is `undefined`. */
export type Registry = ReadonlyMap<string, CompiledCondition | undefined>;

/**
 * Reads one registry entry once into a compiled condition, or the reason it is
 * malformed. `check` and `code` are read a single time (a getter cannot answer
 * differently after validation), and `check` is bound to the entry so a method
 * that reads `this` works.
 */
function compileEntry(
	name: string,
	entry: unknown,
): CompiledCondition | string {
	if (typeof entry === 'function') {
		return { name, check: entry as Condition };
	}
	const shape = 'a condition is a function or `{ check, code? }`';
	if (typeof entry !== 'object' || entry === null) return shape;
	let check: unknown;
	let code: unknown;
	try {
		({ check, code } = entry as { check?: unknown; code?: unknown });
	} catch (error) {
		throw new TypeError(
			`compilePolicy(): reading the condition "${name}" threw: ${error instanceof Error ? error.message : String(error)}`,
			{ cause: error },
		);
	}
	if (typeof check !== 'function') {
		return `${shape}: \`check\` must be a function`;
	}
	if (code !== undefined && !nonBlank(code)) {
		return `${shape}: ${CODE_BLANK_HINT}`;
	}
	const run = check as Condition;
	return {
		name,
		check: (context) => run.call(entry, context),
		...(code === undefined ? {} : { code }),
	};
}

/**
 * Checks every registered entry once, before the rules (including one no rule
 * names), and returns the valid ones as compiled conditions by name. A
 * malformed entry is one issue and stays in the map as `undefined`, so a rule
 * naming it adds no second one.
 */
export function checkRegistry(
	registry: Readonly<Record<string, ConditionEntry>>,
	issues: RulesIssue[],
): Registry {
	const compiled = new Map<string, CompiledCondition | undefined>();
	for (const [name, entry] of Object.entries(registry)) {
		// An entry set to `undefined` is as good as absent (an optional spread, say).
		if (entry === undefined) continue;
		const result = compileEntry(name, entry);
		if (typeof result === 'string') {
			issues.push({ path: `conditions.${name}`, message: result });
			compiled.set(name, undefined);
		} else {
			compiled.set(name, result);
		}
	}
	return compiled;
}

/**
 * Whether `entry` is a condition entry the registry accepts: a function, or an
 * object with a function `check` and a non-blank `code` when it has one. What
 * `compilePolicy` takes as a `conditions` value, for callers that list names.
 */
export function isConditionEntry(entry: unknown): entry is ConditionEntry {
	try {
		return typeof compileEntry('', entry) !== 'string';
	} catch {
		// A throwing getter is no entry: fail closed, so signing refuses it.
		return false;
	}
}

/** Resolves `when` names to conditions, recording the unknown ones. */
export function resolveConditions(
	rule: Rule,
	where: string,
	registry: Registry,
	issues: RulesIssue[],
): CompiledCondition[] {
	const resolved: CompiledCondition[] = [];
	for (const [index, name] of (rule.when ?? []).entries()) {
		const condition = registry.get(name);
		if (condition) resolved.push(condition);
		else if (!registry.has(name)) {
			const known = [...registry].flatMap(([key, value]) =>
				value ? [key] : [],
			);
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
