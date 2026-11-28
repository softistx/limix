import type { ConditionContext } from '../rules';
import type { CompiledCondition } from '../rules/compile/types';
import type { Step, TermStep } from './steps';

/** What a failed `when` walk names: the condition that stopped it and its registered code, if any. */
export interface FailedCondition {
	readonly name: string;
	readonly code?: string | undefined;
}

/**
 * Every named condition must hold. A predicate that throws, or answers
 * anything but `true`, denies: the walk stops at the first one that fails.
 * `names` and `conditions` line up, since compiling refuses an unknown name.
 * A `check` that is not a function throws on the call, which denies too.
 */
export async function whenStep(
	names: readonly string[],
	conditions: readonly CompiledCondition[],
	context: ConditionContext,
): Promise<{ step: Step; failed?: FailedCondition }> {
	const terms: TermStep[] = [];
	let failed: FailedCondition | undefined;
	for (const [index, name] of names.entries()) {
		const condition = conditions[index];
		let note: string | undefined;
		let passed = false;
		try {
			passed = (await condition?.check(context)) === true;
		} catch (error) {
			note = `threw: ${error instanceof Error ? error.message : String(error)}`;
		}
		const code = condition?.code;
		terms.push({
			label: name,
			passed,
			note,
			...(code !== undefined && !passed ? { code } : {}),
		});
		if (!passed) {
			failed = { name, code };
			break;
		}
	}
	return {
		step: {
			kind: 'when',
			label: 'every condition must hold',
			passed: failed === undefined,
			terms,
		},
		...(failed ? { failed } : {}),
	};
}
