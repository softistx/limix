import { describe, expect, it } from 'bun:test';
import { compileMatcher } from './matcher';
import fixtures from './matcher.differential.fixtures.json';

// The matcher is a port of path-to-regexp v8.4.2. The fixtures file holds what
// that library answered, generated once and never regenerated: path-to-regexp
// is not a dependency of this repository. Each pattern is either refused by the
// reference (`refused`) or comes with three paths and the reference's outcome.

type Outcome =
	| { kind: 'refused' }
	| { kind: 'error'; name: string }
	| { kind: 'match'; path: string; params: Record<string, unknown> };

type Entry =
	| { pattern: string; refused: true }
	| { pattern: string; cases: { path: string; want: Outcome }[] };

type Observed = Outcome | (Outcome & { kind: 'match' } & { proto: boolean });

function run(match: (path: string) => unknown, path: string): Observed {
	try {
		const result = match(path) as
			| false
			| { path: string; params: Record<string, unknown> };
		if (result === false) return { kind: 'refused' };
		return {
			kind: 'match',
			path: result.path,
			params: { ...result.params },
			proto: Object.getPrototypeOf(result.params) === null,
		};
	} catch (error) {
		return {
			kind: 'error',
			name: error instanceof URIError ? 'URIError' : 'other',
		};
	}
}

describe('compileMatcher against the frozen path-to-regexp v8.4.2 reference', () => {
	it('agrees on result, refusal, error kind and null-prototype params', () => {
		const entries = fixtures.patterns as Entry[];
		let compared = 0;
		let matched = 0;
		let refusedPatterns = 0;
		for (const entry of entries) {
			compared++;
			let ours: ((path: string) => unknown) | undefined;
			try {
				ours = compileMatcher(entry.pattern);
			} catch {}
			// A pattern the reference refuses, the matcher must refuse too.
			expect([entry.pattern, !ours]).toEqual([
				entry.pattern,
				'refused' in entry,
			]);
			if ('refused' in entry || !ours) {
				refusedPatterns++;
				continue;
			}
			for (const { path, want } of entry.cases) {
				const got = run(ours, path);
				const expected =
					want.kind === 'match' ? { ...want, proto: true } : want;
				expect([entry.pattern, path, got]).toEqual([
					entry.pattern,
					path,
					expected,
				]);
				if (want.kind === 'match') matched++;
			}
		}
		expect(compared).toBe(4000);
		// The fixtures must exercise both sides, or the spec proves nothing.
		expect(matched).toBeGreaterThan(300);
		expect(refusedPatterns).toBeGreaterThan(50);
	});
});
