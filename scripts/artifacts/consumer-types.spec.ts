import { describe, expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	checkResolutions,
	classify,
	ownerOf,
	probeConfig,
	probeSource,
	RESOLUTIONS,
} from './consumer-types';

const OURS = new Set(['@softistx/limix']);

describe('probeSource', () => {
	test('imports and exports every subpath', () => {
		expect(probeSource(['a', 'a/b'])).toBe(
			"import * as s0 from 'a';\nimport * as s1 from 'a/b';\n\nexport { s0, s1 };\n",
		);
	});

	test('imports a JSON subpath with its attribute', () => {
		expect(probeSource(['a/x.json'])).toBe(
			"import * as s0 from 'a/x.json' with { type: 'json' };\n\nexport { s0 };\n",
		);
	});
});

describe('probeConfig', () => {
	test('reads the libraries, under each resolution', () => {
		const options = RESOLUTIONS.map(
			(r) => probeConfig(r)['compilerOptions'] as Record<string, unknown>,
		);
		expect(options.map((o) => o['moduleResolution'])).toEqual([
			'nodenext',
			'bundler',
		]);
		expect(options.map((o) => o['skipLibCheck'])).toEqual([false, false]);
	});
});

describe('ownerOf', () => {
	test('names the package of the last node_modules', () => {
		expect(ownerOf('../node_modules/@softistx/limix/dist/a.d.ts')).toBe(
			'@softistx/limix',
		);
		expect(ownerOf('../node_modules/.bun/x/node_modules/hono/a.d.ts')).toBe(
			'hono',
		);
		expect(ownerOf('probe.ts')).toBeUndefined();
	});
});

describe('classify', () => {
	test('tells our errors from a third party’s', () => {
		const found = classify(
			[
				'../node_modules/@softistx/limix/dist/a.d.ts(1,2): error TS2305: no member',
				'  Type detail on its own line.',
				'probe.ts(1,1): error TS2307: cannot find module',
				"error TS2688: Cannot find type definition file for 'bun'.",
				'../node_modules/hono/dist/b.d.ts(3,4): error TS2344: not assignable',
			].join('\n'),
			OURS,
		);
		expect(found.ours).toHaveLength(3);
		expect([...found.thirdParty.keys()]).toEqual(['hono']);
	});

	const missing = `node_modules/@softistx/limix/dist/a.d.ts(2,15): error TS2305: Module '"@other/dep/sub"' has no exported member 'Span'.`;

	test('blames a dependency whose extensionless re-exports hide it', () => {
		const found = classify(
			`${missing}\nnode_modules/@other/dep/dist/index.d.ts(1,1): error TS2834: add an extension`,
			OURS,
		);
		expect(found.ours).toEqual([]);
		expect(found.thirdParty.get('@other/dep')).toHaveLength(2);
	});

	test('blames it too when the member is one of its namespace', () => {
		const line = `node_modules/@softistx/limix/dist/a.d.ts(1,1): error TS2694: Namespace '"/tmp/x/node_modules/@other/dep/dist/index"' has no exported member 'Span'.`;
		const found = classify(
			`${line}\nnode_modules/@other/dep/dist/index.d.ts(1,1): error TS2834: add an extension`,
			OURS,
		);
		expect(found.ours).toEqual([]);
		expect(found.thirdParty.get('@other/dep')).toHaveLength(2);
	});

	test('keeps a missing member as ours when the dependency is sound', () => {
		expect(classify(missing, OURS).ours).toEqual([missing]);
		const unrelated =
			'node_modules/@other/dep/dist/i.d.ts(1,1): error TS2420: class';
		expect(classify(`${missing}\n${unrelated}`, OURS).ours).toEqual([missing]);
	});
});

describe('checkResolutions', () => {
	async function check(exitCode: number, output: string) {
		const dir = await mkdtemp(join(tmpdir(), 'consumer-types-spec-'));
		try {
			return await checkResolutions(dir, ['a'], OURS, async () => ({
				exitCode,
				output,
			}));
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	}

	test('passes with no error of ours', async () => {
		expect(await check(0, '')).toBe(true);
		expect(
			await check(2, 'node_modules/hono/a.d.ts(1,1): error TS1: theirs'),
		).toBe(true);
	});

	test('fails on an error of ours, or a compiler that named none', async () => {
		expect(await check(2, 'probe.ts(1,1): error TS2307: gone')).toBe(false);
		expect(await check(1, 'killed')).toBe(false);
	});
});
