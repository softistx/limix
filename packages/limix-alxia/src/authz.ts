import type { Empty } from '@softistx/alxia';
import type {
	Claims,
	CompiledPolicy,
	PolicySource,
	Refusal,
	RelationChecker,
} from '@softistx/limix';
import { limixGuard } from './guard';
import {
	checkOptions,
	type LimixAlxiaOptions,
	type MapRefusal,
	type RoutesOf,
} from './options';

export interface AuthzOptions<Ctx extends object = Empty> {
	/** The compiled rules, or a source that may hold none yet (fails closed). */
	policy: CompiledPolicy | PolicySource;
	/** Who is calling; see `principalClaims` for an OIDC principal. One context serves REST and GraphQL, so read keys both have (`request`, what a middleware added). */
	claims: (ctx: Ctx) => Claims | Promise<Claims>;
	/** The relations port, or a function of the context. Needed when the rules use relations. */
	relations?: RelationChecker | ((ctx: Ctx) => RelationChecker);
	/** Rewords a refusal (REST signature; GraphQL fields get the same wording, without the field it belongs to). */
	mapRefusal?: MapRefusal<Ctx>;
	/** Called once each time the source stops holding a policy, or one that does not fit the routes; REST and GraphQL report one outage once. */
	onUnavailable?: () => void;
	/** Called once per policy that does not fit the app, with what is wrong; `console.error` says it when absent. */
	onMismatch?: (problems: readonly string[]) => void;
}

/**
 * A GraphQL field's answer, the shape of limix-graxia's `RefusalAnswer`. It is
 * written out here, not imported, so the main entry needs no optional peer;
 * `authz.types.spec.ts` (under `graphql/`) holds the two together.
 */
export interface AuthzGraphqlAnswer {
	code?: string;
	message?: string;
	status?: number;
	params?: Record<string, unknown> | null;
}

/** What `limixGraphql` takes beyond graphql()'s options: spread it in. */
export interface AuthzGraphql<Ctx extends object = Empty> {
	limix: LimixAlxiaOptions<Ctx>;
	mapRefusal?: (
		refusal: Refusal,
		at: unknown,
		ctx: Ctx,
	) => AuthzGraphqlAnswer | undefined;
}

export interface Authz<Ctx extends object = Empty> {
	/** The options object `limixGuard` and `limixGraphql` share for `app`: the same object on each call, so one outage is reported once. */
	options(app: RoutesOf): LimixAlxiaOptions<Ctx>;
	/** `limixGuard` with the preset's options: `app.use(authz.guard(app))`, before the routes. */
	guard(app: RoutesOf): ReturnType<typeof limixGuard<Ctx>>;
	/** The extras of `limixGraphql(app, { schema, ...authz.graphql(app) })`. */
	graphql(app: RoutesOf): AuthzGraphql<Ctx>;
}

/**
 * The whole wiring of limix on an alxia app in one call: the rules, who is
 * calling, relations and the refusal wording given once, a guard for the REST
 * routes and the extras of a GraphQL endpoint behind the same rules.
 */
export function createAuthz<Ctx extends object = Empty>(
	options: AuthzOptions<Ctx>,
): Authz<Ctx> {
	// The same checks as the guard's, now, under this name; the app is checked by `guard(app)`.
	checkOptions(
		'createAuthz()',
		(typeof options === 'object' && options !== null
			? { ...options, app: { routes: [] } }
			: options) as never,
	);
	const { policy, claims, relations, mapRefusal, onUnavailable, onMismatch } =
		options;
	const held = new WeakMap<RoutesOf, LimixAlxiaOptions<Ctx>>();
	const optionsFor = (app: RoutesOf): LimixAlxiaOptions<Ctx> => {
		let made = held.get(app);
		if (made === undefined) {
			made = {
				policy,
				claims,
				app,
				...(relations === undefined ? {} : { relations }),
				...(mapRefusal === undefined ? {} : { mapRefusal }),
				...(onUnavailable === undefined ? {} : { onUnavailable }),
				...(onMismatch === undefined ? {} : { onMismatch }),
			};
			held.set(app, made);
		}
		return made;
	};
	const forGraphql =
		mapRefusal &&
		((refusal: Refusal, _at: unknown, ctx: Ctx) => {
			const answer = mapRefusal(refusal, ctx);
			if (answer === undefined || answer instanceof Response) return undefined;
			const { detail, ...rest } = answer;
			return { ...rest, ...(detail === undefined ? {} : { message: detail }) };
		});
	return {
		options: optionsFor,
		guard: (app) => limixGuard(optionsFor(app)),
		graphql: (app) => ({
			limix: optionsFor(app),
			...(forGraphql ? { mapRefusal: forGraphql } : {}),
		}),
	};
}
