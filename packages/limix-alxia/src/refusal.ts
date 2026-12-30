import {
	type BaseContext,
	errorFormat,
	problem,
	problemOf,
	Reply,
} from '@softistx/alxia';
import type { LimixRefusal, Refusal } from '@softistx/limix';
import type { ErrorStatus, MapRefusal } from './options';

const isErrorStatus = (status: number): boolean =>
	Number.isInteger(status) && status >= 400 && status <= 599;

function checkedStatus(status: number): ErrorStatus {
	if (!isErrorStatus(status)) {
		throw new TypeError(
			`limix-alxia: a refusal's status is an HTTP error status (400 to 599), not ${status}`,
		);
	}
	// A number the check above bounded: alxia types its error statuses as a union of literals.
	return status as ErrorStatus;
}

/**
 * The refusal in the format the app answers its errors in: `{ code, params? }`
 * as JSON, or a problem (`detail` the code, `code` and `params` as extensions).
 * A 503 carries `retry-after: 5`. `mapRefusal` may reword it, or answer itself.
 */
export function answer<Ctx extends object>(
	ctx: BaseContext & Ctx,
	refusal: Refusal | LimixRefusal,
	mapRefusal: MapRefusal<Ctx> | undefined,
): Reply | Response {
	const mapped = mapRefusal?.(refusal, ctx);
	if (mapped instanceof Response) return mapped;
	const code = mapped?.code ?? refusal.code;
	const status = checkedStatus(mapped?.status ?? refusal.status);
	const params =
		mapped?.params === undefined
			? Object.keys(refusal.params).length > 0
				? refusal.params
				: null
			: mapped.params;
	const init = status === 503 ? { headers: { 'retry-after': '5' } } : undefined;
	if (errorFormat(ctx) === 'problem') {
		return problem(
			problemOf(ctx, {
				status,
				detail: mapped?.detail ?? code,
				code,
				...(params ? { params } : {}),
			}),
			init,
		);
	}
	return new Reply(
		status,
		{
			code,
			...(mapped?.detail === undefined ? {} : { message: mapped.detail }),
			...(params ? { params } : {}),
		},
		init,
	);
}
