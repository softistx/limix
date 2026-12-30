import type { ConditionContext } from '../rules';
import type { CompiledCondition } from '../rules/compile/types';
import { type Refusal, refusalOfError } from './refusal';
import type { Step, TermStep } from './steps';

/** What a failed `when` walk names: the condition that stopped it, its registered code if any, and the refusal it threw if it threw one. */
export interface FailedCondition {
	readonly name: string;
	readonly code?: string | undefined;
	readonly refusal?: Refusal | undefined;
}

/**
 * The refusal a condition threw, if what it threw is one with an HTTP error
 * status (an integer from 400 to 599). Anything else, a value that throws
 * while it is read included, is `undefined`: the condition is just not passed.
 */
function thrownRefusal(error: unknown): Refusal | undefined {
	try {
		const refusal = refusalOfError(error);
		if (!refusal) return undefined;
		const { status } = refusal;
		return Number.isInteger(status) && status >= 400 && status <= 599
			? refusal
			: undefined;
	} catch {
		return undefined;
	}
}

/**
 * Every named condition must hold. A predicate that throws, or answers
 * anything but `true`, denies: the walk stops at the first one that fails.
 * A thrown refusal (`thrownRefusal`) is kept, to answer the caller with.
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
		let refusal: Refusal | undefined;
		try {
			passed = (await condition?.check(context)) === true;
		} catch (error) {
			refusal = thrownRefusal(error);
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
			failed = { name, code, refusal };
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
