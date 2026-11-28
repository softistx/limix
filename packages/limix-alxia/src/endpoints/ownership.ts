import type { RoutesOf } from '../options';
import {
	appOfGuard,
	type ChainHook,
	type Definition,
	guardOfApp,
	handlerOf,
	label,
	sameKind,
} from './registry';

const isMiddleware = (hook: ChainHook, run: unknown): boolean =>
	hook.kind === 'middleware' && (hook.run as unknown) === run;

/**
 * Whether `definition` was declared behind the registered guard `later`: the
 * app `later` was given holds the definition itself, or the one a mount copied
 * (same handler, kind, method, schema and exact path), and that definition's
 * chain holds this very hook `step` (the object that follows the asking guard in
 * `definition`'s chain, not merely the same guard). A route a prefixless
 * plugin's guard merely leaked onto owns nothing of that guard.
 */
function ownedBy(definition: Definition, step: ChainHook): boolean {
	if (step.kind !== 'middleware') return false;
	const later: unknown = step.run;
	if (typeof later !== 'function') return false;
	const app = appOfGuard.get(later);
	if (app === undefined) return false;
	return [...app.routes, ...(app.sockets ?? [])].some(
		(d) =>
			(d === definition ||
				(handlerOf(d) === handlerOf(definition) &&
					sameKind(d, definition) &&
					d.schema === definition.schema)) &&
			definition.path === d.path &&
			d.derive.includes(step),
	);
}

/**
 * Whether the matched definition `definition`, reached through the guard `self`,
 * is left to a guard that runs right after it, which alone judges it. All of
 * this holds, each checked on the definition itself: (1) the very next hook of
 * its chain after `self` is a middleware with no `when` that is another
 * registered limix guard `later` (a hook of any kind between them, a cache that
 * answers for one, and both guards judge); (2) the app `later` was given
 * declares this route (`ownedBy`); (3) that definition's chain holds `later`.
 * Otherwise `self` judges: fail closed.
 */
export function judgedLater(definition: Definition, self: unknown): boolean {
	const chain = definition.derive;
	const at = chain.findIndex((hook) => isMiddleware(hook, self));
	const next = at < 0 ? undefined : chain[at + 1];
	if (next === undefined || next.kind !== 'middleware') return false;
	if (next.when !== undefined || (next.run as unknown) === self) return false;
	return ownedBy(definition, next);
}

/**
 * The routes and sockets of `app` that a registered guard of the chain owns
 * after `self` but not right after it: a hook stands between, so both guards
 * judge the route.
 */
export function separatedGuards(app: RoutesOf, self: unknown): string[] {
	return [...app.routes, ...(app.sockets ?? [])]
		.filter((definition) => {
			const chain = definition.derive;
			const at = chain.findIndex((hook) => isMiddleware(hook, self));
			return (
				at >= 0 &&
				!judgedLater(definition, self) &&
				chain
					.slice(at + 1)
					.some(
						(hook) =>
							hook.kind === 'middleware' &&
							hook.when === undefined &&
							(hook.run as unknown) !== self &&
							ownedBy(definition, hook),
					)
			);
		})
		.map(label);
}

/** Whether a guard of a group or plugin judges `definition` of `app` instead of the guard of `app`. */
export function judgedElsewhere(
	app: RoutesOf,
	definition: Definition,
): boolean {
	const self = guardOfApp.get(app);
	return self !== undefined && judgedLater(definition, self);
}
