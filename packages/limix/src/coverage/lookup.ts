import { findRoute, standInsOf, takesAll } from '../evaluation/rest-routes';
import type { CompiledRestRoute } from '../rules';

export interface OperationRoute {
	route: CompiledRestRoute;
	/**
	 * `exact`: the rule's own pattern. `pattern`: an earlier rule's matcher took
	 * the path (or this rule's own, for a spelling it does not share).
	 * `wildcard`: the rule is for method `*`, whichever way the path was found.
	 */
	match: 'exact' | 'pattern' | 'wildcard';
}

/**
 * The route `evaluateRest` would pick for an operation, found through the same
 * `findRoute`: one walk in document order, the operation read as an
 * already-matched route (with and without `global.basePath`), so the rule a
 * request to it meets is the first whose pattern is the operation or whose
 * matcher takes it.
 *
 * A whole-segment brace (`/docs/{id}`) is read as a parameter only when the
 * limix reading finds no rule: `evaluateRest` never reads it so.
 *
 * A matcher hit is refused for an operation path holding a wildcard (`*name`)
 * or an optional group that holds a parameter (`{/:id}`): a matcher may take
 * only some of the request paths that operation stands for, so coverage cannot
 * claim it.
 */
export function findOperationRoute(
	routes: readonly CompiledRestRoute[],
	path: string,
	basePath: string | undefined,
): OperationRoute | undefined {
	// A plain-text group is optional, as the matcher reads it. Only when that
	// finds no rule is a whole-segment brace (`/docs/{id}`, an OpenAPI spelling)
	// read as a parameter, so a rule a request could reach never hides behind it.
	const hit =
		findRoute(routes, { route: path }, basePath) ??
		findRoute(routes, { route: path }, basePath, true);
	if (!hit) return undefined;
	const taken = earlierTaking(routes, hit.route, path, basePath) ?? hit.route;
	const match =
		taken.method === '*'
			? 'wildcard'
			: taken === hit.route && hit.exact
				? 'exact'
				: 'pattern';
	return { route: taken, match };
}

/**
 * For an operation path that opens (a wildcard, or an optional group holding a
 * parameter), `findRoute` stops at the rule that spells it. An earlier rule
 * that takes every stand-in of it (a wildcard as one, two and three segments, an
 * optional group both ways) meets those requests first at run time, so it is
 * the rule that applies.
 */
function earlierTaking(
	routes: readonly CompiledRestRoute[],
	hit: CompiledRestRoute,
	path: string,
	basePath: string | undefined,
): CompiledRestRoute | undefined {
	if (standInsOf(path) || standInsOf(path, false, true) === undefined) {
		return undefined;
	}
	for (const alternatives of [false, true]) {
		const standIns = standInsOf(path, alternatives, true);
		if (!standIns) continue;
		const based = basePath ? standIns.map((s) => basePath + s) : undefined;
		for (const candidate of routes.slice(0, routes.indexOf(hit))) {
			if (
				takesAll(candidate, standIns) ||
				(based && takesAll(candidate, based))
			) {
				return candidate;
			}
		}
	}
	return undefined;
}
