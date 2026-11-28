import type { CompiledPolicy } from '../rules';
import { DEFAULT_FROM } from '../rules/terms';
import {
	type Claims,
	type ClaimsInput,
	claimsReader,
	isAuthenticated,
} from './claims';
import { heldPolicy, noPolicy, type PolicyInput } from './held';
import { ALLOW, type Decision, forbidden, unauthenticated } from './refusal';
import type { RelationChecker } from './relations';
import { findRoute, ruleSetsForMethod } from './rest-routes';
import { applyRule } from './rule';
import type { Explanation, Step } from './steps';

/** What the integration read off the request. */
export interface RestRequest {
	params?: Readonly<Record<string, unknown>> | undefined;
	query?: Readonly<Record<string, unknown>> | undefined;
	/** The parsed JSON body; only needed when a relation term reads `json.`. */
	json?: unknown;
}

interface RestBase {
	/** The HTTP method, any case. */
	method: string;
	/**
	 * The caller, or a function that reads it: called at most once per
	 * evaluation, only when the matched rule needs the caller.
	 */
	claims: ClaimsInput;
	request?: RestRequest | undefined;
	relations?: RelationChecker | undefined;
	/** Handed to `when` conditions as `info`. */
	info?: unknown;
}

/**
 * What the integration read off the request, and where: an already-matched
 * `route` pattern (as the rules file spells it), the request `path`, or both.
 * Both follow document order: the first rule whose pattern is `route` or whose
 * matcher takes `path` applies, `route` is not tried first. Neither is a type
 * error.
 */
export type RestInput = RestBase &
	(
		| { route: string; path?: string | undefined }
		| { path: string; route?: string | undefined }
	);

/** Every step of a REST evaluation: what `evaluateRest` reduces to its decision. */
export async function decideRest(
	input: PolicyInput,
	call: RestInput,
): Promise<Explanation> {
	const read = claimsReader(call.claims, 'evaluateRest');
	const policy = heldPolicy(input);
	if (!policy) return noPolicy();
	// A JS caller may pass `null` or a number: anything but a string is no
	// route, so a missing route never falls through to `unmatched: allow`.
	if (typeof call.route !== 'string' && typeof call.path !== 'string') {
		throw new TypeError('evaluateRest: pass the `route` or the `path`');
	}
	const method = call.method.toUpperCase();
	const steps: Step[] = [];
	const sets = ruleSetsForMethod(policy, method);
	// A route in two sets (a `*` rule, for HEAD) is judged once.
	const judged = new Set<unknown>();
	for (const [index, routes] of sets.entries()) {
		const match = findRoute(routes, call, policy.global.basePath);
		if (!match && index < sets.length - 1) continue;
		if (match && judged.has(match.route)) continue;
		if (match) judged.add(match.route);
		const decision = match
			? await applyMatch(match, method, call, read, steps)
			: await unmatched(policy, method, call, read, steps);
		if (!decision.allow) return { decision, steps };
	}
	return { decision: ALLOW, steps };
}

async function applyMatch(
	{ route, params }: NonNullable<ReturnType<typeof findRoute>>,
	method: string,
	call: RestInput,
	read: () => Promise<Claims>,
	steps: Step[],
): Promise<Decision> {
	const request = {
		params: { ...params, ...call.request?.params },
		query: call.request?.query ?? {},
		json: call.request?.json,
	};
	steps.push({
		kind: 'match',
		// A method `*` rule is named as such: the request's method is not its own.
		label: `${route.method === '*' ? '*' : method} ${route.pattern}`,
		passed: true,
	});
	return applyRule(
		route.rule,
		route.conditions,
		read,
		(claims) => ({
			claims,
			relations: call.relations,
			roots: {
				param: request.params,
				query: request.query,
				json: request.json,
			},
			defaultFrom: DEFAULT_FROM.rest,
			context: {
				claims,
				request,
				...(call.info === undefined ? {} : { info: call.info }),
			},
		}),
		steps,
	);
}

/** What no rule names gets: open under `unmatched: allow`, 401 or 403 under `deny`. */
async function unmatched(
	policy: CompiledPolicy,
	method: string,
	call: RestInput,
	read: () => Promise<Claims>,
	steps: Step[],
): Promise<Decision> {
	// Anything but a known `allow` denies: a hand-built policy never opens by accident.
	const open = policy.global.unmatched === 'allow';
	steps.push({
		kind: 'unmatched',
		label: `no rule names ${method} ${call.route ?? call.path}, and \`global.unmatched\` is ${policy.global.unmatched}`,
		passed: open,
	});
	if (open) return ALLOW;
	return isAuthenticated(await read()) ? forbidden() : unauthenticated();
}

export async function evaluateRest(
	policy: PolicyInput,
	input: RestInput,
): Promise<Decision> {
	return (await decideRest(policy, input)).decision;
}
