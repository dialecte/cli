/**
 * Whether the running cli is foreign to the project of the folder it runs in: a project that depends on the cli is
 * served by its own install, never by the npx cache or by the install of a folder above its repository.
 */
import { dirname, join, sep } from 'node:path'

import { onDiskPathOf } from '../file-system.ts'
import { mainCheckoutAt } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { DECLARING_FIELDS, PACKAGE_MANIFEST_FILE } from '../package-json.constants.ts'
import { workTreeTopOf } from '../review-rounds/worktree-state.ts'
import { CLI_PACKAGE } from '../skills/cli-invocations.constants.ts'
import { isInside } from '../worktree/sibling-links.ts'
import {
	FOREIGN_CLI_LINE,
	FOREIGN_PLACE_ABOVE,
	FOREIGN_PLACE_NPX_CACHE,
	MODULES_FOLDER,
	NPX_CACHE_FOLDER,
} from './cli-floor.constants.ts'
import { manifestOf, startedAsOf, textOf } from './running-cli.ts'

import type { RunningCli } from './cli-floor.types.ts'
import type { ForeignCliAnswer } from './foreign-cli.types.ts'

/** What `command` answers when the running cli is not the project's own install; undefined when it may run. */
export function foreignCliAnswerOf(params: {
	command: string
	argv: readonly string[]
	cwd: string
	running: RunningCli
}): ForeignCliAnswer | undefined {
	const { command, argv, cwd, running } = params
	// both as invoked and as resolved: a link may lead into a cache, or out of one
	const paths = [running.invokedPath, running.realPath].filter((path) => path !== undefined)
	// a cli in neither place is read no further: no file read, no git process
	const cached = paths.some((path) => segmentsOf(path).includes(NPX_CACHE_FOLDER))
	if (!cached && !paths.some((path) => segmentsOf(path).includes(MODULES_FOLDER))) return undefined

	const folder = onDiskPathOf(cwd)
	const top = workTreeTopOf(folder)
	const root = dependentRootOf({ folder, top: top === undefined ? undefined : onDiskPathOf(top) })
	if (root === undefined) return undefined
	const place = cached
		? FOREIGN_PLACE_NPX_CACHE
		: top !== undefined && isAboveRepository({ paths, top: onDiskPathOf(top) })
			? FOREIGN_PLACE_ABOVE
			: undefined
	if (place === undefined) return undefined

	const line = fillMessage({
		template: FOREIGN_CLI_LINE,
		values: { command, started: startedAsOf({ running }), place, root },
	})
	// `doctor --brief` is read at a session start: it says its line and never fails
	return command === 'doctor' && argv.includes('--brief')
		? { stream: 'stdout', line, exitCode: 0 }
		: { stream: 'stderr', line, exitCode: 2 }
}

function segmentsOf(path: string): string[] {
	return path.split(/[\\/]/)
}

/**
 * The folder of the nearest package at or above `folder`, up to the work tree's `top` (the file system's root outside
 * one), when that package depends on the cli; undefined otherwise.
 */
function dependentRootOf(params: { folder: string; top: string | undefined }): string | undefined {
	for (let folder = params.folder; ; folder = dirname(folder)) {
		const text = textOf({ path: join(folder, PACKAGE_MANIFEST_FILE) })
		if (text !== undefined) {
			const manifest = manifestOf({ text })
			const depends = DECLARING_FIELDS.some(
				(field) => manifest?.[field]?.[CLI_PACKAGE] !== undefined,
			)
			return depends ? folder : undefined
		}
		if (folder === params.top || dirname(folder) === folder) return undefined
	}
}

/**
 * One of the paths is in the `node_modules` of a folder that holds the work tree's `top`, that folder not being the
 * main checkout of the repository: a linked worktree inside it uses its install.
 */
function isAboveRepository(params: { paths: readonly string[]; top: string }): boolean {
	const above = params.paths
		.flatMap(modulesHoldersOf)
		.map(onDiskPathOf)
		.filter((holder) => isInside({ path: params.top, folder: holder }))
	if (above.length === 0) return false
	const main = mainCheckoutAt({ folder: params.top, topLevelOnly: true })
	return above.some((holder) => main === undefined || holder !== onDiskPathOf(main))
}

/** Each folder whose `node_modules` holds `path`. */
function modulesHoldersOf(path: string): string[] {
	const segments = path.split(sep)
	return segments.flatMap((segment, index) =>
		segment === MODULES_FOLDER ? [segments.slice(0, index).join(sep) || sep] : [],
	)
}
