/**
 * The running cli as the floor and the self-judge guard read it: what started it, its version, the git checkout of the
 * cli it runs from, and the main checkout of a work tree; the package manifest reads they share.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { realPathOf } from '../file-system.ts'
import { GIT_FOLDER_NAME } from '../git-hooks.constants.ts'
import { mainCheckoutOf } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { PACKAGE_MANIFEST_FILE } from '../package-json.constants.ts'
import { packageRootOf } from '../package-root.ts'
import { readCliVersion } from '../read-cli-version.ts'
import { CLI_PACKAGE } from '../skills/cli-invocations.constants.ts'
import { STARTED_AS_LINKED } from './cli-floor.constants.ts'

import type { PackageJson } from '../package-json.types.ts'
import type { RunningCli } from './cli-floor.types.ts'

/**
 * The cli that runs this process, started by `invokedPath`: its own version (undefined when unreadable) and the real
 * path of what started it.
 */
export function runningCliOf(params: { invokedPath: string }): RunningCli {
	return {
		version: readableCliVersion(),
		invokedPath: params.invokedPath,
		realPath: realPathOf(params.invokedPath),
	}
}

/** The running cli's own version; undefined when it cannot be read. */
function readableCliVersion(): string | undefined {
	try {
		return readCliVersion()
	} catch {
		return undefined
	}
}

/** The running cli as the refusal names it: its invoked path, and its real path when that differs. */
export function startedAsOf(params: { running: RunningCli }): string {
	const { invokedPath, realPath } = params.running
	return invokedPath === realPath
		? invokedPath
		: fillMessage({ template: STARTED_AS_LINKED, values: { invoked: invokedPath, real: realPath } })
}

/** The root of the git checkout of the cli the running cli was started from; undefined when it is none. */
export function cliCheckoutOf(params: { running: RunningCli }): string | undefined {
	const root = packageRootOf(dirname(params.running.realPath))
	if (root === undefined || !existsSync(join(root, GIT_FOLDER_NAME))) return undefined
	const manifest = manifestOf({ text: textOf({ path: join(root, PACKAGE_MANIFEST_FILE) }) })
	return manifest?.name === CLI_PACKAGE ? root : undefined
}

/** The real path of the main checkout of the work tree `root`; undefined when git cannot read it. */
export function mainCheckoutOrNone(params: { root: string }): string | undefined {
	try {
		return realPathOf(mainCheckoutOf(params.root))
	} catch {
		return undefined
	}
}

/** A file's text; undefined when it cannot be read. */
export function textOf(params: { path: string }): string | undefined {
	try {
		return readFileSync(params.path, 'utf8')
	} catch {
		return undefined
	}
}

/** A package.json text parsed; undefined when it is absent, no JSON or no object. */
export function manifestOf(params: { text: string | undefined }): PackageJson | undefined {
	if (params.text === undefined) return undefined
	try {
		const parsed: unknown = JSON.parse(params.text)
		return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
			? (parsed as PackageJson)
			: undefined
	} catch {
		return undefined
	}
}
