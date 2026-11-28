import type { Refusal } from '@softistx/limix';
import { GraphQLError } from 'graphql';
import type { MapRefusal, RefusalAt } from './options';

/** What `refusalError` takes beside the refusal. */
export interface RefusalErrorOptions {
	/** Rewords the refusal's code, message or status. */
	mapRefusal?: MapRefusal<never> | undefined;
	/** The context of the operation, handed to `mapRefusal` as its third argument. */
	ctx?: unknown;
	/** Where the refusal happened. */
	at?: RefusalAt | undefined;
	/** Whether the field is a top-level field of the operation (its HTTP status applies); defaults to `at.root`. */
	topLevel?: boolean | undefined;
}

/**
 * A refusal as a GraphQL error: the message is the code, `extensions.code` and
 * `status` carry it, `params` when there are some. A refused TOP-LEVEL field of
 * the operation also asks for its HTTP status (`extensions.http`, a 503 with
 * `retry-after`); a nested refusal keeps the partial-data response at 200, a
 * root-type field reached through another field included. `topLevel` says which
 * one this is; it defaults to `at.root` for a caller with no resolve info.
 */
export function refusalError(
	refusal: Refusal,
	options: RefusalErrorOptions = {},
): GraphQLError {
	const { mapRefusal, at } = options;
	const topLevel = options.topLevel ?? at?.root === true;
	const mapped = (mapRefusal as MapRefusal<object> | undefined)?.(
		refusal,
		{
			type: at?.type ?? '',
			field: at?.field ?? '',
			...(at?.root === undefined ? {} : { root: at.root }),
		},
		options.ctx as object,
	);
	const code = mapped?.code ?? refusal.code;
	const status = mapped?.status ?? refusal.status;
	const params = Object.keys(refusal.params).length > 0;
	return new GraphQLError(mapped?.message ?? code, {
		extensions: {
			code,
			status,
			...(params ? { params: refusal.params } : {}),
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
