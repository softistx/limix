import type { RoutesOf } from '../options';
import { isEndpoint, label } from './registry';

/** What `app` already declares that is not a `limixGraphql` endpoint: `METHOD path`, `WS path`. */
export function declaredRoutes(app: RoutesOf): string[] {
	return [...app.routes, ...(app.sockets ?? [])]
		.filter((definition) => !isEndpoint(definition))
		.map(label);
}

/**
 * The routes and sockets of `app` (a `limixGraphql` endpoint aside) whose chain
 * does not hold the guard `middleware`: declared before its `use()`, or outside
 * the scope it was used in. They would run without the rules.
 */
export function unguardedRoutes(app: RoutesOf, middleware: unknown): string[] {
	return [...app.routes, ...(app.sockets ?? [])]
		.filter(
			(definition) =>
				!isEndpoint(definition) &&
				!definition.derive.some(
					(hook) => 'run' in hook && (hook.run as unknown) === middleware,
				),
		)
		.map(label);
}
