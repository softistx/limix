import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installedTsc, type Tsc } from './emit';
import { type Installable, installAsConsumer } from './install';
import { type Pkg, ROOT, subpathsOf } from './packages';

/** The two ways a consumer's TypeScript resolves a package. */
export const RESOLUTIONS = [
	{ name: 'nodenext', module: 'nodenext', moduleResolution: 'nodenext' },
	{ name: 'bundler', module: 'esnext', moduleResolution: 'bundler' },
] as const;

/** A module that imports every subpath, so each one's declarations are read. */
export function probeSource(subpaths: readonly string[]): string {
	const imports = subpaths.map((s, i) => {
		// Under `nodenext`, JSON is imported with its attribute or not at all.
		const attribute = s.endsWith('.json') ? " with { type: 'json' }" : '';
		return `import * as s${i} from '${s}'${attribute};`;
	});
	const names = subpaths.map((_, i) => `s${i}`);
	return `${imports.join('\n')}\n\nexport { ${names.join(', ')} };\n`;
}

/** A strict consumer that reads every declaration file it reaches. */
export function probeConfig(
	resolution: (typeof RESOLUTIONS)[number],
): Record<string, unknown> {
	return {
		compilerOptions: {
			types: ['bun'],
			lib: ['ESNext', 'DOM'],
			target: 'ESNext',
			module: resolution.module,
			moduleResolution: resolution.moduleResolution,
			strict: true,
			exactOptionalPropertyTypes: true,
			noUncheckedIndexedAccess: true,
			noEmit: true,
			pretty: false,
			skipLibCheck: false,
		},
		include: ['probe.ts'],
	};
}

/** The errors tsc reported: ours, and each third-party package's. */
export type Diagnostics = {
	ours: string[];
	thirdParty: Map<string, string[]>;
};

/** The package a path inside `node_modules` belongs to, if it is in one. */
export function ownerOf(path: string): string | undefined {
	const last = path.split('node_modules/').slice(1).pop();
	if (last === undefined) return undefined;
	const [first = '', second = ''] = last.split('/');
	return first.startsWith('@') ? `${first}/${second}` : first;
}

/**
 * The dependency whose broken re-exports this error of ours comes from, if it
 * does: a member "missing" from a package whose own declarations import
 * without an extension, which `nodenext` then does not follow.
 */
function upstreamOf(
	line: string,
	theirs: ReadonlyMap<string, string[]>,
): string | undefined {
	const specifier = /error TS(?:2305|2614|2694|2724): [^']*'"([^"]+)"'/.exec(
		line,
	)?.[1];
	if (specifier === undefined) return undefined;
	const name = ownerOf(`node_modules/${specifier}`) ?? specifier;
	const extensionless = theirs
		.get(name)
		?.some((l) => /error TS283[45]:/.test(l));
	return extensionless ? name : undefined;
}

/**
 * Sorts tsc's plain output by whose fault each error is. An error in a file of
 * no dependency (the probe's own, or one with no file) is ours, as is one in a
 * file of ours unless a dependency's broken re-exports cause it.
 */
export function classify(
	output: string,
	ours: ReadonlySet<string>,
): Diagnostics {
	const found: Diagnostics = { ours: [], thirdParty: new Map() };
	for (const line of output.split('\n')) {
		if (!/(^|: )error TS\d+:/.test(line)) continue;
		const owner = ownerOf(line.split('(')[0] ?? '');
		if (owner === undefined || ours.has(owner)) {
			found.ours.push(line);
			continue;
		}
		const theirs = found.thirdParty.get(owner) ?? [];
		found.thirdParty.set(owner, [...theirs, line]);
	}
	found.ours = found.ours.filter((line) => {
		const name = upstreamOf(line, found.thirdParty);
		if (name !== undefined) found.thirdParty.get(name)?.push(line);
		return name === undefined;
	});
	return found;
}

/** Type-checks `subpaths` from `workdir`'s install, once per resolution. */
export async function checkResolutions(
	workdir: string,
	subpaths: readonly string[],
	ours: ReadonlySet<string>,
	tsc: Tsc = installedTsc(workdir),
): Promise<boolean> {
	let sound = true;
	for (const resolution of RESOLUTIONS) {
		const dir = join(workdir, `types-${resolution.name}`);
		await mkdir(dir, { recursive: true });
		await Bun.write(join(dir, 'probe.ts'), probeSource(subpaths));
		await Bun.write(
			join(dir, 'tsconfig.json'),
			JSON.stringify(probeConfig(resolution)),
		);
		const { exitCode, output } = await tsc(dir);
		const found = classify(output, ours);
		const theirs = [...found.thirdParty.values()].flat().length;
		// A compiler that failed and named no error has checked nothing.
		const crashed = exitCode !== 0 && found.ours.length + theirs === 0;
		const ok = found.ours.length === 0 && !crashed;
		sound &&= ok;
		console.log(
			`  ${ok ? 'ok  ' : 'FAIL'}    ${resolution.name}: ${subpaths.length} subpaths, ` +
				`${found.ours.length} error(s) of ours, ${theirs} in third-party types`,
		);
		for (const line of found.ours) console.log(`            ${line}`);
		if (crashed) console.log(output.trim());
		for (const [name, lines] of found.thirdParty) {
			console.log(`          third party: ${name}, ${lines.length} error(s)`);
			console.log(`            ${lines[0]}`);
			// Those in our own files are what a consumer of ours sees.
			for (const line of lines) {
				if (ours.has(ownerOf(line.split('(')[0] ?? '') ?? '')) {
					console.log(`            in ours: ${line}`);
				}
			}
		}
	}
	return sound;
}

/**
 * Installs `packed` in a fresh project of its own and type-checks every
 * subpath of `packages`, as each installed manifest declares them, with
 * `skipLibCheck` off; false on an error of ours. A project of its own, so
 * that nothing another check installed resolves for it.
 */
export async function consumerTypes(
	packages: readonly Pick<Pkg, 'name'>[],
	packed: Installable,
): Promise<boolean> {
	console.log('\nType-checking every subpath from a fresh consumer…\n');
	const root = await Bun.file(join(ROOT, 'package.json')).json();
	const workdir = await mkdtemp(join(tmpdir(), 'limix-types-'));
	try {
		const bunTypes = { '@types/bun': root.devDependencies['@types/bun'] };
		if (!(await installAsConsumer(workdir, packed, bunTypes))) return false;
		const subpaths: string[] = [];
		for (const { name } of packages) {
			const manifest = await Bun.file(
				join(workdir, 'node_modules', name, 'package.json'),
			).json();
			console.log(`  ${name}@${manifest.version}`);
			subpaths.push(...subpathsOf(name, manifest.exports ?? {}));
		}
		const ours = new Set(packages.map((p) => p.name));
		return await checkResolutions(workdir, subpaths, ours);
	} finally {
		await rm(workdir, { recursive: true, force: true });
	}
}
