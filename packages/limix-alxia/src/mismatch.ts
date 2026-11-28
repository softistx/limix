import type { CompiledPolicy } from '@softistx/limix';
import type { LimixAlxiaOptions } from './options';

const reports = new WeakMap<object, WeakSet<CompiledPolicy>>();

/**
 * Tells `onMismatch` (else `console.error`) why a policy does not fit the app,
 * once per policy for one `limix` options object: `limixGuard` and
 * `limixGraphql` sharing it report a bad policy once, whichever side sees it
 * first.
 */
export function reportMismatch(
	options: LimixAlxiaOptions<never>,
	policy: CompiledPolicy,
	problems: readonly string[],
): void {
	const told = reports.get(options) ?? new WeakSet<CompiledPolicy>();
	reports.set(options, told);
	if (told.has(policy)) return;
	told.add(policy);
	if (options.onMismatch) options.onMismatch(problems);
	else {
		console.error(
			`limix-alxia: the policy does not fit the app, every request is refused with 503:\n- ${problems.join('\n- ')}`,
		);
	}
}
