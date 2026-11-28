import type { RouteDefinition, SocketDefinition } from '@softistx/alxia';
import type { RoutesOf } from '../options';

/**
 * What `limixGraphql` declared, so the guard leaves it to the field guard and
 * `alxiaOperations` leaves it out of the REST list. Told apart by the handler
 * (a route's `handler`, a socket's `handlers`): a plugin or a group mounting
 * the app copies the definition and keeps the handler, so the copy is still
 * known, and a REST route that merely shares the path is not.
 */
export const handlers = new WeakSet<object>();
/** The guard (its middleware) each app took, and the app each guard was given. */
export const guardOfApp = new WeakMap<object, unknown>();
export const appOfGuard = new WeakMap<object, RoutesOf>();

export type Definition = RouteDefinition | SocketDefinition;
export type ChainHook = Definition['derive'][number];

export const handlerOf = (definition: Definition): object =>
	'handler' in definition ? definition.handler : definition.handlers;

/** Records the routes and sockets one `limixGraphql` call declared. */
export function registerEndpoints(
	routes: readonly RouteDefinition[],
	sockets: readonly SocketDefinition[],
): void {
	for (const definition of [...routes, ...sockets]) {
		handlers.add(handlerOf(definition));
	}
}

/** Whether `limixGraphql` declared this route or socket (or what a plugin or group made of it). */
export const isEndpoint = (definition: Definition): boolean =>
	handlers.has(handlerOf(definition));

/**
 * The definition of `app` that answers `method` at the declared path `route`
 * (what `ctx.route` holds), as alxia's own `route()` picks it: the socket a
 * websocket `upgrade` asks for first, then the route of that method, a HEAD's
 * GET, an `all` route, and last the socket a plain GET reaches (its 426).
 * `undefined` when `app` holds none.
 */
export function definitionOf(
	app: RoutesOf,
	method: string,
	route: string,
	upgrade = false,
): Definition | undefined {
	const socket = app.sockets?.find((candidate) => candidate.path === route);
	if (upgrade && socket) return socket;
	const here = app.routes.filter((candidate) => candidate.path === route);
	const named = (name: string) => here.find((c) => c.method === name);
	return (
		named(method) ??
		(method === 'HEAD' ? named('GET') : undefined) ??
		named('ALL') ??
		(method === 'GET' || method === 'HEAD' ? socket : undefined)
	);
}

export const label = (definition: Definition): string =>
	'handler' in definition
		? `${definition.method} ${definition.path}`
		: `WS ${definition.path}`;

/** Records that `middleware` is the guard of `app`, so an outer guard can tell it from any other middleware. */
export function registerGuard(app: RoutesOf, middleware: object): void {
	guardOfApp.set(app, middleware);
	appOfGuard.set(middleware, app);
}

export const sameKind = (a: Definition, b: Definition): boolean =>
	'handler' in a ? 'handler' in b && a.method === b.method : !('handler' in b);

/** One rule set per service: a second guard on the same app is a mistake. */
export function claimApp(app: object): void {
	if (guardOfApp.has(app)) {
		throw new TypeError(
			'limixGuard(): this app already has a limix guard; one rule set guards one service. Put the guard on a group to keep it to part of the routes',
		);
	}
	guardOfApp.set(app, undefined);
}
