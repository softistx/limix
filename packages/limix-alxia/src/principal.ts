import type { Claims } from '@softistx/limix';

/**
 * The caller an OIDC resource-server middleware verified, as plain data: no
 * auth package is imported, any middleware's principal that has these fields
 * fits.
 */
export interface Principal {
	/** The token's `sub`: who the caller is. */
	readonly sub: string;
	/** The tenant the token was issued for, when the issuer scopes tokens to one. */
	readonly tenant?: string;
	/** The token's scopes, one entry each (not the space-separated string). */
	readonly scopes: readonly string[];
	/** Roles the token carries; leave them off when roles are relations asked on demand. */
	readonly roles?: readonly string[];
	/** The OAuth client the token was issued to (`azp` / `client_id`). */
	readonly clientId?: string;
}

export interface PrincipalClaimsOptions {
	/** The `subject.type` the relations port is asked about. Default `'user'`. */
	subjectType?: string;
}

/**
 * The limix claims of a verified principal: `authenticated`, the `subject`
 * (`{ type: 'user', id: sub }`), `scope` (the scopes joined by a space, which
 * `permissions` rules read), `roles` when present, and `tenant` and `clientId`
 * as extra claims a `when` condition can read. Nothing is read from a token:
 * the principal is trusted as verified.
 */
export function claimsOfPrincipal(
	principal: Principal,
	options: PrincipalClaimsOptions = {},
): Claims {
	if (typeof principal !== 'object' || principal === null) {
		throw new TypeError('claimsOfPrincipal(): pass the principal');
	}
	const { sub, tenant, scopes, roles, clientId } = principal;
	if (typeof sub !== 'string' || sub === '') {
		throw new TypeError(
			'claimsOfPrincipal(): the principal needs a non-empty `sub`',
		);
	}
	if (!Array.isArray(scopes) || scopes.some((s) => typeof s !== 'string')) {
		throw new TypeError(
			'claimsOfPrincipal(): the principal needs `scopes`, a list of strings',
		);
	}
	if (roles !== undefined && !isStrings(roles)) {
		throw new TypeError(
			'claimsOfPrincipal(): `roles` is a list of strings when present',
		);
	}
	return {
		authenticated: true,
		subject: { type: options.subjectType ?? 'user', id: sub },
		scope: scopes.join(' '),
		...(roles === undefined ? {} : { roles }),
		...(tenant === undefined ? {} : { tenant }),
		...(clientId === undefined ? {} : { clientId }),
	};
}

function isStrings(value: unknown): value is readonly string[] {
	return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

/**
 * A `claims` function for the guard from a reader of the principal: a request
 * the reader answers with `undefined` or `null` (no verified caller) is
 * `{ authenticated: false }`, any other gets `claimsOfPrincipal`.
 */
export function principalClaims<Ctx extends object>(
	read: (
		ctx: Ctx,
	) => Principal | null | undefined | Promise<Principal | null | undefined>,
	options: PrincipalClaimsOptions = {},
): (ctx: Ctx) => Promise<Claims> {
	return async (ctx) => {
		const principal = await read(ctx);
		return principal === undefined || principal === null
			? { authenticated: false }
			: claimsOfPrincipal(principal, options);
	};
}
