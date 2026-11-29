import type { Empty } from '@softistx/alxia';
import type {
	Claims,
	CompiledPolicy,
	PolicySource,
	RelationChecker,
} from '@softistx/limix';
import { limixGuard } from './guard';
import type { LimixAlxiaOptions, MapRefusal, RoutesOf } from './options';

export interface AuthzOptions<Ctx extends object = Empty> {
	/** The compiled rules, or a source that may hold none yet (fails closed). */
	rules: CompiledPolicy | PolicySource;
	/** Who is calling; see `principalClaims` for an OIDC principal. */
	claims: (ctx: Ctx) => Claims | Promise<Claims>;
	/** The relations port, or a function of the context. Needed when the rules use relations. */
	relations?: RelationChecker | ((ctx: Ctx) => RelationChecker);
	/** Rewords a refusal (REST signature; GraphQL fields get the same wording). */
	mapRefusal?: MapRefusal<Ctx>;
	onUnavailable?: () => void;
	onMismatch?: (problems: readonly string[]) => void;
}

/** What `limixGraphql` takes beyond graphql()'s options: spread it in. */
export interface AuthzMount<Ctx extends object = Empty> {
	limix: LimixAlxiaOptions<Ctx>;
	mapRefusal?: (
		refusal: Parameters<MapRefusal<Ctx>>[0],
		at: unknown,
		ctx: Ctx,
	) =>
		| {
				code?: string;
				message?: string;
				status?: number;
				params?: Record<string, unknown> | null;
		  }
		| undefined;
}

export interface Authz<Ctx extends object = Empty> {
	/** The options object `limixGuard` and `limixGraphql` share, for `app`. */
	options(app: RoutesOf): LimixAlxiaOptions<Ctx>;
	/** `limixGuard` with the preset's options: `app.use(authz.guard(app))`, before the routes. */
	guard(app: RoutesOf): ReturnType<typeof limixGuard<Ctx>>;
	/** The extras of `limixGraphql(app, { schema, ...authz.mount(app) })`. */
	mount(app: RoutesOf): AuthzMount<Ctx>;
}

/**
 * The whole wiring of limix on an alxia app in one call: the rules, who is
 * calling, relations and the refusal wording given once, a guard for the REST
 * routes and the mount of a GraphQL endpoint behind the same rules.
 */
export function createAuthz<Ctx extends object = Empty>(
	options: AuthzOptions<Ctx>,
): Authz<Ctx> {
	if (typeof options !== 'object' || options === null) {
		throw new TypeError('createAuthz(): pass the options');
	}
	const { rules, claims, relations, mapRefusal, onUnavailable, onMismatch } =
		options;
	if (typeof rules !== 'object' || rules === null) {
		throw new TypeError(
			'createAuthz(): pass `rules`, a compiled policy or a policy source',
		);
	}
	if (typeof claims !== 'function') {
		throw new TypeError(
			"createAuthz(): pass `claims`, a function of the context returning the caller's claims",
		);
	}
	const optionsFor = (app: RoutesOf): LimixAlxiaOptions<Ctx> => ({
		policy: rules,
		claims,
		app,
		...(relations === undefined ? {} : { relations }),
		...(mapRefusal === undefined ? {} : { mapRefusal }),
		...(onUnavailable === undefined ? {} : { onUnavailable }),
		...(onMismatch === undefined ? {} : { onMismatch }),
	});
	const forGraphql =
		mapRefusal &&
		((refusal: Parameters<MapRefusal<Ctx>>[0], _at: unknown, ctx: Ctx) => {
			const answer = mapRefusal(refusal, ctx);
			if (answer === undefined || answer instanceof Response) return undefined;
			const { detail, ...rest } = answer;
			return { ...rest, ...(detail === undefined ? {} : { message: detail }) };
		});
	return {
		options: optionsFor,
		guard: (app) => limixGuard(optionsFor(app)),
		mount: (app) => ({
			limix: optionsFor(app),
			...(forGraphql ? { mapRefusal: forGraphql } : {}),
		}),
	};
}
