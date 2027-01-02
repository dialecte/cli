/**
 * What `npx --no-install dialecte` would run in a folder (`npxRunsTheCli`): true only where npm would run the bin of
 * `@dialecte/cli`. Whatever the rule does not know is refused; no process is run and npm is never asked.
 */
import { delimiter, dirname, join, posix } from 'node:path'

import { manifestOf, textOf } from '../lib/cli-floor/running-cli.ts'
import { isExecutableFile } from '../lib/editor/find-executable.ts'
import { isPresent, realPathOf } from '../lib/file-system.ts'
import { INSTALLED_CLI_BIN_PATH } from '../lib/gate/gate-config.constants.ts'
import { binOf } from '../lib/own-cli-command.ts'
import { PACKAGE_MANIFEST_FILE } from '../lib/package-json.constants.ts'
import { packageRootOf } from '../lib/package-root.ts'
import { CLI_BIN, CLI_PACKAGE } from '../lib/skills/cli-invocations.constants.ts'
import { isRecord } from '../lib/skills/declared-surface.ts'
import {
	BIN_KEY_SEPARATOR_PATTERN,
	NPM_SETTINGS_FILE,
} from './orchestrate-line-readiness.constants.ts'

import type { NpxManifest } from './orchestrate-line-readiness.types.ts'

export function npxRunsTheCli(params: { folder: string }): boolean {
	const folder = realPathOf(params.folder)
	// npm puts `<folder>/node_modules/.bin` on the PATH, where the delimiter would cut the folder's name apart
	if (folder.includes(delimiter)) return false
	const manifest = manifestAt({ folder })
	if (manifest === undefined) return false
	if (isPresent(join(folder, NPM_SETTINGS_FILE)) || isBelowWorkspace({ folder })) return false
	if (manifest.name === CLI_PACKAGE) {
		const bin = onlyCliBinOf({ manifest })
		return bin !== undefined && isExecutableFile(join(folder, bin))
	}
	return !offersOwnBin({ manifest }) && leadsToInstalledCli({ folder })
}

/** The package.json of a folder; undefined when it cannot be read. */
function manifestAt(params: { folder: string }): NpxManifest | undefined {
	return manifestOf({ text: textOf({ path: join(params.folder, PACKAGE_MANIFEST_FILE) }) })
}

/** Whether a folder above has a package.json that declares workspaces or cannot be read. */
function isBelowWorkspace(params: { folder: string }): boolean {
	for (let below = params.folder; dirname(below) !== below; below = dirname(below)) {
		const folder = dirname(below)
		if (!isPresent(join(folder, PACKAGE_MANIFEST_FILE))) continue
		const manifest = manifestAt({ folder })
		if (manifest === undefined || manifest.workspaces !== undefined) return true
	}
	return false
}

/** Whether a package may offer a `dialecte` bin of its own, which npm runs before an installed one. */
function offersOwnBin(params: { manifest: NpxManifest }): boolean {
	const { bin, directories } = params.manifest
	if (isRecord(directories) && directories.bin !== undefined) return true
	if (bin === undefined) return false
	if (!isRecord(bin)) return true
	return cliBinKeyCountOf({ bin }) > 0
}

/** How many keys of a `bin` map npm names `dialecte`. */
function cliBinKeyCountOf(params: { bin: unknown }): number {
	if (!isRecord(params.bin)) return 0
	return Object.keys(params.bin).filter(function namesTheCli(key) {
		return posix.basename(key.replace(BIN_KEY_SEPARATOR_PATTERN, '/')) === CLI_BIN
	}).length
}

/** The cli package's own `dialecte` bin; undefined when it has none or more than one key names it. */
function onlyCliBinOf(params: { manifest: NpxManifest }): string | undefined {
	return cliBinKeyCountOf({ bin: params.manifest.bin }) > 1 ? undefined : binOf(params.manifest)
}

/** Whether the folder's `node_modules/.bin/dialecte` leads to the bin of an installed `@dialecte/cli`. */
function leadsToInstalledCli(params: { folder: string }): boolean {
	const target = realPathOf(join(params.folder, INSTALLED_CLI_BIN_PATH))
	const root = packageRootOf(dirname(target))
	if (root === undefined || !isExecutableFile(target)) return false
	const manifest = manifestAt({ folder: root })
	if (manifest?.name !== CLI_PACKAGE) return false
	const bin = onlyCliBinOf({ manifest })
	return bin !== undefined && realPathOf(join(root, bin)) === target
}
