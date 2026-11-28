import { describe, expect, test } from 'bun:test';
import { alxia } from '@softistx/alxia';
import { compilePolicy, definePolicy } from '@softistx/limix';
import { coverage } from '@softistx/limix/coverage';
import { call } from './app.fixtures';
import { limixGuard } from './guard';
import { fencesOf } from './guide.fixtures';
import { alxiaOperations } from './operations';
import { checkRoutes } from './setup-check';

const GUIDE = new URL('../docs/alxia.md', import.meta.url);
const EXAMPLE = new URL('../examples/conditional-routes.ts', import.meta.url);
const MARKER = 'checked: conditional-routes.ts';

const { appFor, restRulesFor } = await import(EXAMPLE.href);
type Mounted = { oauth: boolean; console: boolean };

const policyFor = (mounted: Mounted) =>
	compilePolicy(
		definePolicy({
			limix: 1,
			global: { unmatched: 'deny' },
			rest: restRulesFor(mounted),
		}),
	);
const combinations: Mounted[] = [false, true].flatMap((oauth) =>
	[false, true].map((console) => ({ oauth, console })),
);

describe('the "Routes mounted conditionally" guide', () => {
	test('its checked fence is a byte copy of the example', async () => {
		const fences = fencesOf(await Bun.file(GUIDE).text()).filter(
			(fence) => fence.marker === MARKER,
		);
		expect(fences.length).toBe(1);
		expect(fences[0]?.body.trimEnd()).toBe(
			(await Bun.file(EXAMPLE).text()).trimEnd(),
		);
	});

	test('the section is in the guide and the troubleshooting entries link to it', async () => {
		const guide = await Bun.file(GUIDE).text();
		expect(guide).toContain('## Routes mounted conditionally');
		const trouble = await Bun.file(
			new URL('../docs/troubleshooting.md', import.meta.url),
		).text();
		const links = trouble.split('(alxia.md#routes-mounted-conditionally)');
		expect(links.length).toBeGreaterThanOrEqual(3);
	});
});

describe('rules built from the mounting flags', () => {
	for (const mounted of combinations) {
		test(`oauth ${mounted.oauth}, console ${mounted.console}: no issue, nothing uncovered`, () => {
			const app = appFor(mounted);
			const policy = policyFor(mounted);
			expect(checkRoutes(policy, app)).toEqual([]);
			expect(coverage(policy, alxiaOperations(app)).summary.uncovered).toBe(0);
		});
	}

	test('the all-flags rules on an app without oauth: one unmatched-rule issue and a 503', async () => {
		const all = { oauth: true, console: true };
		const without = { oauth: false, console: true };
		const app = alxia();
		app.use(
			limixGuard({
				policy: policyFor(all),
				claims: () => ({ authenticated: false }),
				app,
			}),
		);
		app.get('/health', ({ reply }) => reply(200, { ok: true }));
		app.get('/console', ({ reply }) => reply(200, { ok: true }));
		const issues = checkRoutes(policyFor(all), appFor(without));
		expect(issues.map((issue) => issue.kind)).toEqual(['unmatched-rule']);
		const res = await call(app, '/health');
		expect(res.status).toBe(503);
		expect(await res.json()).toMatchObject({
			code: 'limix.errors.unavailable',
			params: { reason: 'policy-mismatch' },
		});
	});
});
