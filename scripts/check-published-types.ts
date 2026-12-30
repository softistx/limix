#!/usr/bin/env bun

/**
 * The consumer type check of `verify:artifacts`, on published versions: run it
 * after a release.
 *
 *     bun run check:published-types                  # the versions this tree has
 *     bun run check:published-types @softistx/limix@1.2.3 …
 *
 * A package named with no version, or not named while others are, is left to
 * the version in the working tree. Optional peers are read from the tree's
 * manifests.
 */

import { join } from 'node:path';
import { consumerTypes } from './artifacts/consumer-types';
import { type Pkg, readPackages } from './artifacts/packages';

/** The version to install of each package: asked for, else the tree's. */
export function versionsToCheck(
	packages: readonly Pick<Pkg, 'name' | 'version'>[],
	asked: readonly string[],
): Record<string, string> {
	const versions = Object.fromEntries(packages.map((p) => [p.name, p.version]));
	for (const one of asked) {
		const at = one.lastIndexOf('@');
		const [name, version] =
			at > 0 ? [one.slice(0, at), one.slice(at + 1)] : [one, undefined];
		if (!(name in versions)) {
			throw new Error(`${name} is not a package of this repository`);
		}
		if (version) versions[name] = version;
	}
	return versions;
}

async function main(): Promise<boolean> {
	const all = await readPackages();
	const manifests = await Promise.all(
		all.map((p) => Bun.file(join(p.dir, 'package.json')).json()),
	);
	const packages = all.filter((_, i) => !manifests[i].private);
	const published = manifests.filter((m) => !m.private);
	const overrides = versionsToCheck(packages, process.argv.slice(2));
	return consumerTypes(packages, {
		tarballs: published.map((manifest) => ({ manifest })),
		overrides,
	});
}

if (import.meta.main && !(await main())) {
	process.exit(1);
}
