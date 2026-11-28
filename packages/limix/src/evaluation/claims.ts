/** Who or what a relation is asked about, and the object it is asked on: `{ type, id }` as in janus. */
export interface Subject {
	readonly type: string;
	readonly id: string;
}

/**
 * The caller, as the integration read it from its own credential. A rule only
 * ever sees this: the evaluators never read a header, a cookie or a token.
 */
export interface Claims {
	/** Whether the credential named a caller at all. */
	readonly authenticated: boolean;
	/** The `{ type, id }` the relations port is asked about. */
	readonly subject?: Subject;
	/** Read by `roles`: a role holds when it is in this list; a value that is not a list holds nothing. */
	readonly roles?: readonly string[];
	/**
	 * Read by `permissions`, together with `scope`: a permission must be a token
	 * of `scope`, and also in this list when it is present. A value that is not a
	 * list holds nothing.
	 */
	readonly permissions?: readonly string[];
	/**
	 * Space-separated OAuth scopes. A permission must be a token of `scope`, and
	 * also in `permissions` when that list is present; without `scope` (or with
	 * one that is not a string) no permission holds.
	 */
	readonly scope?: string;
	/** Anything else the issuer sent; a `when` condition can read it. */
	readonly [claim: string]: unknown;
}

export function isAuthenticated(claims: Claims): boolean {
	return claims.authenticated === true;
}

/**
 * The caller as an evaluator takes it: the claims, or a function that reads
 * them. A function is called at most once per evaluation, only when the matched
 * rule needs the caller; it may be async.
 */
export type ClaimsInput = Claims | (() => Claims | Promise<Claims>);

/**
 * One evaluation's reader of the claims: a function is called on the first
 * read and its answer kept for the rest of this evaluation, never longer (the
 * reader is built per call, so one caller's claims are never another's). A
 * function that resolves to anything but an object throws, so a rule never
 * runs on claims it did not get.
 */
export function claimsReader(
	input: ClaimsInput,
	evaluator: 'evaluateRest' | 'evaluateField',
): () => Promise<Claims> {
	if (typeof input === 'function') {
		let held: Promise<Claims> | undefined;
		return () => {
			held ??= (async () => {
				const claims: unknown = await input();
				if (typeof claims !== 'object' || claims === null) {
					throw new TypeError(
						`${evaluator}: the claims function must return a claims object`,
					);
				}
				return claims as Claims;
			})();
			return held;
		};
	}
	if (typeof input !== 'object' || input === null) {
		throw new TypeError(`${evaluator}: pass the \`claims\``);
	}
	return () => Promise.resolve(input);
}
