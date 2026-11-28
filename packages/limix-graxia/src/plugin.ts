import {
	createStateKey,
	definePlugin,
	type Empty,
	type OnExecuteDone,
	type OnExecutePayload,
} from '@softistx/graxia';
import { pluginContext } from './claims';
import { isGuarded } from './guard';
import { checkOptions, type LimixGraxiaOptions } from './options';
import { remapPayload } from './remap';

/**
 * The context of the operation, kept in graxia's per-operation state (forked
 * for each operation of a socket), never in this module's or the plugin's
 * scope: `mapRefusal` must only ever see the context of its own operation.
 */
const CONTEXT = createStateKey<object>('limix-graxia.context');

/**
 * The graxia plugin of `guardSchema()`: adds `ctx.limix.claims()` (read once per
 * operation), refuses to start on a schema `guardSchema()` did not make (its fields
 * would be open), and gives a refusal a resolver threw the same error a guarded
 * field answers, in every result: plain, each subscription event, each
 * `@defer`/`@stream` payload.
 *
 * ```ts
 * const options = { policy, claims: (ctx: { request: Request }) => claimsOf(ctx) };
 * createGraxia({
 *   schema: guardSchema(schema, options),
 *   plugins: [limixGraxia(options)],
 * });
 * ```
 */
export function limixGraxia<Ctx extends object = Empty>(
	options: LimixGraxiaOptions<Ctx>,
) {
	checkOptions('limixGraxia()', options);
	const remap = ({ args, state }: OnExecutePayload<Ctx>) => {
		const ctx = args.contextValue;
		state.set(CONTEXT, ctx);
		return (done: OnExecuteDone) => {
			if (done.result !== undefined) {
				done.setResult(
					remapPayload(done.result, {
						mapRefusal: options.mapRefusal,
						ctx,
						statusExtension: options.statusExtension,
					}),
				);
			}
		};
	};
	return definePlugin<Ctx>()({
		name: 'limix',
		setup: ({ schema }) => {
			if (!isGuarded(schema)) {
				throw new TypeError(
					'limixGraxia(): the schema was not made by guardSchema(schema, options), so its fields would be open. Pass the guarded schema to createGraxia()',
				);
			}
		},
		onContext: ({ context }) =>
			pluginContext(
				() => options.claims(context),
				() => {
					const { relations } = options;
					return typeof relations === 'function'
						? relations(context)
						: relations;
				},
			),
		onExecute: remap,
		onSubscribe: remap,
		onResultChunk: ({ chunk, setChunk, state }) => {
			// No context yet (a chunk sent before onExecute or onSubscribe ran, such
			// as a failed socket message): the refusal keeps its own wording rather
			// than meet a `mapRefusal` with no context.
			const ctx = state.get(CONTEXT);
			const next = remapPayload(chunk, {
				mapRefusal: ctx === undefined ? undefined : options.mapRefusal,
				ctx,
				statusExtension: options.statusExtension,
			});
			if (next !== chunk) setChunk(next);
		},
	});
}
