import type { Empty } from '@softistx/graxia';
import type {
	Claims,
	CompiledPolicy,
	PolicySource,
	Refusal,
	RelationChecker,
} from '@softistx/limix';
import { isPolicySource } from '@softistx/limix';

/**
 * Where a refusal happened: the field, and whether it is an operation root field.
 * `type` is `''` for a refusal a resolver threw (its result carries no parent type).
 */
export interface RefusalAt {
	type: string;
	field: string;
	root?: boolean;
}

/** What `mapRefusal` may change on a refusal's GraphQL error. */
export interface RefusalAnswer {
	code?: string;
	message?: string;
	/** An HTTP error status, 400 to 599; anything else throws. */
	status?: number;
	/** Replaces the refusal's `params` (`{}` leaves an empty object); `null` drops them from `extensions`. */
	params?: Record<string, unknown> | null;
}

/**
 * Rewords a refusal. `ctx` is the context of the operation the refusal belongs
 * to (the resolver's context for a guarded field, the operation's own context
 * for a refusal a resolver threw), never another operation's.
 */
export type MapRefusal<Ctx extends object = Empty> = (
	refusal: Refusal,
	at: RefusalAt,
	ctx: Ctx,
) => RefusalAnswer | undefined;

export interface LimixGraxiaOptions<Ctx extends object = Empty> {
	/** The compiled rules, or a source that may hold none yet (fails closed). */
	policy: CompiledPolicy | PolicySource;
	/** Who is calling: read once per operation with the plugin, once per governed field without it, and only when the matched rule needs the caller (not for a `public` rule or `unmatched: allow`). */
	claims: (ctx: Ctx) => Claims | Promise<Claims>;
	/** The relations port, or a function of the context. */
	relations?: RelationChecker | ((ctx: Ctx) => RelationChecker);
	/** Rewords a refusal's code, message or status; it also gets the context of the operation (to word it in the caller's language, say). */
	mapRefusal?: MapRefusal<Ctx>;
	/** A named field that is non-null would turn a refusal into a null parent: `'refuse'` (default) rejects it at `guardSchema`; a `public` rule is exempt, it never refuses. */
	nonNull?: 'refuse' | 'allow';
	/** `false` leaves `extensions.status` off every refusal (`code`, `params` and a top-level field's `http.status` stay, so the HTTP status is unchanged); default `true`. */
	statusExtension?: boolean;
	/**
	 * An extra fit check on a policy a source holds, beyond the schema check: a
	 * held policy it rejects is answered 503 `policy-mismatch`, as one that does
	 * not fit the schema is. Called once per held policy (its verdict is kept),
	 * for a source only: a static policy is yours to check before `guardSchema`.
	 */
	fits?: (policy: CompiledPolicy) => boolean;
	/** Called once each time a policy source stops holding a policy. */
	onUnavailable?: () => void;
}

/** Fails fast on a wiring mistake, naming the caller. */
export function checkOptions(
	caller: string,
	options: LimixGraxiaOptions<never>,
): void {
	if (typeof options !== 'object' || options === null) {
		throw new TypeError(`${caller}: pass the options`);
	}
	const { policy } = options;
	if (typeof policy !== 'object' || policy === null) {
		throw new TypeError(
			`${caller}: pass \`policy\`, a compiled policy or a policy source`,
		);
	}
	if (!isPolicySource(policy) && !('global' in policy)) {
		throw new TypeError(
			`${caller}: \`policy\` is neither a compiled policy (compilePolicy(...)) nor a policy source`,
		);
	}
	if (typeof options.claims !== 'function') {
		throw new TypeError(
			`${caller}: pass \`claims\`, a function of the context returning the caller's claims`,
		);
	}
	if (
		!isPolicySource(policy) &&
		policy.usesRelations &&
		options.relations === undefined
	) {
		throw new TypeError(
			`${caller}: the rules use relations; pass \`relations\`, a RelationChecker (janusRelations() from @softistx/limix-janus) or a function of the context returning one`,
		);
	}
	const { nonNull } = options;
	if (nonNull !== undefined && nonNull !== 'refuse' && nonNull !== 'allow') {
		throw new TypeError(`${caller}: \`nonNull\` is 'refuse' or 'allow'`);
	}
	if (options.fits !== undefined && typeof options.fits !== 'function') {
		throw new TypeError(`${caller}: \`fits\` is a function`);
	}
	const { statusExtension } = options;
	if (statusExtension !== undefined && typeof statusExtension !== 'boolean') {
		throw new TypeError(`${caller}: \`statusExtension\` is a boolean`);
	}
}
