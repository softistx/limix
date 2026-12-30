import { describe, expect, it } from 'bun:test';
import { holdsPermission } from './permit';
import { applyRule } from './rule';
import type { Step } from './steps';

const granted = { scope: 'docs:read docs:write', permissions: ['docs:write'] };

describe('holdsPermission', () => {
	it('holds what an authenticated caller was granted', () => {
		const can = holdsPermission({ authenticated: true, ...granted });
		expect(can('docs:write')).toBe(true);
		expect(can('docs:read')).toBe(false);
	});

	it.each([false, undefined, null, 'true', 1])(
		'holds nothing when `authenticated` is %p',
		(authenticated) => {
			const claims = { ...granted, authenticated } as never;
			expect(holdsPermission(claims)('docs:write')).toBe(false);
		},
	);
});

describe('the `permissions` term of a hand-built `public` rule', () => {
	// The compiler refuses `public` beside `permissions`; the ladder still reads
	// the grants of whoever passed its floor, signed in or not.
	const run = async (scope: string) => {
		const steps: Step[] = [];
		const claims = { authenticated: false, scope };
		const decision = await applyRule(
			{ public: true, permissions: [['docs:write']] },
			[],
			async () => claims,
			(read) => ({ claims: read }) as never,
			steps,
		);
		return decision.allow;
	};

	it('passes on a granted scope and refuses without it', async () => {
		expect(await run('docs:write')).toBe(true);
		expect(await run('docs:read')).toBe(false);
	});
});
