import {
	type ConditionEntry,
	compilePolicy,
	definePolicy,
	type TypedRulesInput,
} from '../rules';
import type { Claims } from './claims';
import type { RelationChecker, RelationQuery } from './relations';

type Document = TypedRulesInput;

/** Compiles a document with the conditions a spec registers. */
export function policyOf(
	document: Omit<Document, 'limix'>,
	conditions: Record<string, ConditionEntry> = {},
) {
	return compilePolicy(definePolicy({ limix: 1, ...document }), {
		conditions,
	});
}

export const anonymous: Claims = { authenticated: false };

export const user = (extra: Partial<Claims> = {}): Claims => ({
	authenticated: true,
	subject: { type: 'user', id: 'u1' },
	...extra,
});

/** A checker that records each call and answers by a function of the query. */
export function recordingChecker(
	answer: (query: RelationQuery) => boolean = () => true,
) {
	const calls: RelationQuery[][] = [];
	const checker: RelationChecker = {
		check: async (queries) => {
			calls.push(queries);
			return queries.map(answer);
		},
	};
	return { checker, calls };
}

/** A claims function that counts its reads, for the lazy-claims specs. */
export function countingClaims(
	read: () => Claims | Promise<Claims> = () => user(),
) {
	const probe = {
		reads: 0,
		claims: () => {
			probe.reads++;
			return read();
		},
	};
	return probe;
}

/** A claims function that must never run: it throws and counts. */
export function forbiddenClaims() {
	return countingClaims(() => {
		throw new Error('the claims must not be read');
	});
}
