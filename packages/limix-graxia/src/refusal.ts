import type { Empty } from '@softistx/graxia';
import type { Refusal } from '@softistx/limix';
import { GraphQLError } from 'graphql';
import type { MapRefusal, RefusalAt } from './options';

/** What `refusalError` takes beside the refusal. A `mapRefusal` comes with the `ctx` it gets as its third argument. */
export type RefusalErrorOptions<Ctx extends object = Empty> = {
	/** Where the refusal happened. */
	at?: RefusalAt | undefined;
	/** Whether the field is a top-level field of the operation (its HTTP status applies); defaults to `at.root`. */
	topLevel?: boolean | undefined;
	/** `false` leaves `extensions.status` out (`code`, `params` and the top-level `http.status` stay); defaults to `true`. */
	statusExtension?: boolean | undefined;
} & (
	| {
			mapRefusal?: undefined;
			/** The context of the operation, handed to `mapRefusal`. */
			ctx?: Ctx | undefined;
	  }
	| {
			/** Rewords the refusal's code, message or status. */
			mapRefusal: MapRefusal<Ctx>;
			/** The context of the operation, handed to `mapRefusal` as its third argument. */
			ctx: Ctx;
	  }
);

/**
 * What the internal builder takes: one plain object, the hook and its context
 * paired by the caller.
 */
export interface BuildRefusalOptions {
	mapRefusal?: MapRefusal<never> | undefined;
	ctx?: unknown;
	at?: RefusalAt | undefined;
	topLevel?: boolean | undefined;
	statusExtension?: boolean | undefined;
}

const isErrorStatus = (status: number): boolean =>
	Number.isInteger(status) && status >= 400 && status <= 599;

/**
 * The refusal as a GraphQL error, with no union to satisfy: the plugin and the
 * field guard hold the options' own `mapRefusal` and the operation's context,
 * which pair by construction.
 */
export function buildRefusalError(
	refusal: Refusal,
	options: BuildRefusalOptions,
): GraphQLError {
	const { at } = options;
	const topLevel = options.topLevel ?? at?.root === true;
	const where = {
		type: at?.type ?? '',
		field: at?.field ?? '',
		...(at?.root === undefined ? {} : { root: at.root }),
	};
	// The hook takes the context of the options' own type, which this module cannot name.
	const mapped = options.mapRefusal?.(refusal, where, options.ctx as never);
	const code = mapped?.code ?? refusal.code;
	if (mapped?.status !== undefined && !isErrorStatus(mapped.status)) {
		throw new TypeError(
			`limix-graxia: mapRefusal answered status ${mapped.status}, which is not an HTTP error status (400 to 599)`,
		);
	}
	const status = mapped?.status ?? refusal.status;
	const params =
		mapped?.params === undefined
			? Object.keys(refusal.params).length > 0
				? refusal.params
				: null
			: mapped.params;
	return new GraphQLError(mapped?.message ?? code, {
		extensions: {
			code,
			...(options.statusExtension === false ? {} : { status }),
			...(params === null ? {} : { params }),
			...(topLevel
				? {
						http: {
							status,
							...(status === 503 ? { headers: { 'retry-after': '5' } } : {}),
						},
					}
				: {}),
		},
	});
}

/**
 * A refusal as a GraphQL error: the message is the code, `extensions.code` and
 * `status` (unless `statusExtension` is `false`) carry it, `params` when there are some. A refused TOP-LEVEL field of
 * the operation also asks for its HTTP status (`extensions.http`, a 503 with
 * `retry-after`); a nested refusal keeps the partial-data response at 200, a
 * root-type field reached through another field included. `topLevel` says which
 * one this is; it defaults to `at.root` for a caller with no resolve info.
 */
export function refusalError<Ctx extends object = Empty>(
	refusal: Refusal,
	options: RefusalErrorOptions<Ctx> = {},
): GraphQLError {
	return buildRefusalError(refusal, options);
}
