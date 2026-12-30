import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RulesError } from '../rules/error';
import { EXAMPLE_POLICY, EXAMPLE_YAML } from '../rules/example.fixtures';
import { loadRules } from './load';

describe('loadRules', () => {
	let dir: string;
	beforeEach(async () => {
		dir = await mkdtemp(join(tmpdir(), 'limix-rules-'));
	});
	afterEach(() => rm(dir, { recursive: true, force: true }));

	async function write(name: string, text: string): Promise<string> {
		const path = join(dir, name);
		await writeFile(path, text);
		return path;
	}

	it('reads YAML (.yaml and .yml) and JSON by extension', async () => {
		const json = JSON.stringify({ limix: 1, global: { unmatched: 'allow' } });
		expect(await loadRules(await write('a.yaml', EXAMPLE_YAML))).toEqual(
			EXAMPLE_POLICY,
		);
		expect(await loadRules(await write('a.yml', EXAMPLE_YAML))).toEqual(
			EXAMPLE_POLICY,
		);
		expect(await loadRules(await write('a.json', json))).toEqual({
			limix: 1,
			global: { unmatched: 'allow' },
		});
	});

	it('names the file in a validation error', async () => {
		const path = await write('bad.yaml', 'limix: 1\nglobal: {}\n');
		await expect(loadRules(path)).rejects.toThrow(
			`Invalid rules in ${path}: 1 issue`,
		);
	});

	it('refuses another extension and an unreadable document', async () => {
		const txt = await write('a.txt', 'limix: 1');
		await expect(loadRules(txt)).rejects.toThrow(
			/unsupported extension `\.txt`/,
		);
		const broken = await write('b.json', '{ nope');
		const error = await loadRules(broken).catch((e: unknown) => e);
		expect(error).toBeInstanceOf(RulesError);
		expect((error as RulesError).issues[0]?.message).toMatch(/^not readable: /);
	});

	it('refuses a YAML file with a repeated key, listing every one', async () => {
		const path = await write(
			'd.yaml',
			'limix: 1\nglobal:\n  unmatched: allow\n  unmatched: deny\nlimix: 1\n',
		);
		const error = await loadRules(path).catch((e) => e);
		expect(error).toBeInstanceOf(RulesError);
		expect((error as RulesError).issues.map((i) => i.message)).toEqual([
			'duplicate key "unmatched" at line 4 (first at line 3)',
			'duplicate key "limix" at line 5 (first at line 1)',
		]);
		expect((error as RulesError).message).toContain(path);
	});

	it('refuses a YAML file of several documents', async () => {
		const path = await write('m.yaml', `${EXAMPLE_YAML}\n---\nlimix: 1\n`);
		await expect(loadRules(path)).rejects.toThrow(
			'a rules file holds one YAML document',
		);
	});
});
