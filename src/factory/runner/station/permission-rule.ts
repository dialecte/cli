import { lstatSync, realpathSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, parse, relative, sep } from 'node:path'

import { commandDecisionOf } from './command-decision.ts'
import {
	PROTECTED_ANYWHERE_NAMES,
	PROTECTED_IGNORED_CODE_POINTS,
	PROTECTED_LAST_NAME,
	PROTECTED_PATH_REASON,
} from './command-rules.constants.ts'
import {
	PATH_SEPARATORS,
	PERMISSION_FALLBACK,
	PERMISSION_RULES,
} from './permission-rule.constants.ts'
import { stationRefusalOf } from './station-refusal.ts'

import type { PermissionRequest, PermissionRule, StationAccess } from '../runner.types.ts'
import type { RunnableStation, StationRunRefusal } from './station-run.types.ts'

/**
 * The rule that answers a permission request by its kind, the station's access and where its paths really are; a
 * shell command by the station's own list, and a write to what the listed commands load is held.
 */
export function permissionRuleOf(params: {
	access: StationAccess
	station: RunnableStation
	/** The hooks folder in both its spellings (`protectedFoldersOf`). */
	protectedFolders: readonly string[]
	worktree: string
	lotFolder: string
	/** The path walk; defaults to `insidePathOf`. */
	resolve?: (path: string) => string | undefined
}): PermissionRule {
	const { access, station, protectedFolders, worktree, lotFolder, resolve = insideOf } = params

	function isInside(path: string): boolean {
		return allInside({ paths: [path], roots: [worktree, lotFolder], resolve })
	}

	return function answerOf({ request }) {
		const kind = kindOf({ request })
		if (kind === 'execute') {
			const { rawInput } = request.toolCall
			return commandDecisionOf({ station, rawInput, worktree, isInside })
		}

		const cell = kind === undefined ? undefined : PERMISSION_RULES[kind]?.[access]
		if (cell === undefined || cell === 'ask') return { decision: PERMISSION_FALLBACK }
		if (cell === 'allow' || cell === 'reject') return { decision: cell }

		const isChange = cell === 'allow-inside-worktree'
		const roots = isChange ? [worktree] : [worktree, lotFolder]
		const paths = locationsOf({ request })
		if (!allInside({ paths, roots, resolve })) return { decision: PERMISSION_FALLBACK }

		const isHeld =
			isChange &&
			(isProtected({ paths, worktree, protectedFolders, resolve }) ||
				(kind === 'move' && !isPlainFileMove({ paths })))
		if (isHeld) return { decision: PERMISSION_FALLBACK, because: PROTECTED_PATH_REASON }

		return { decision: 'allow' }
	}
}

/** The hooks folder of a worktree in both its spellings, or the refusal when it cannot be read. */
export function protectedFoldersOf(params: {
	worktree: string
	hooksFolderAt(params: { worktree: string }): string | undefined | StationRunRefusal
}): readonly string[] | StationRunRefusal {
	const { worktree, hooksFolderAt } = params
	const folder = hooksFolderAt({ worktree })
	if (folder === undefined) return []
	if (typeof folder !== 'string') return folder

	const real = insidePathOf({ path: folder })
	if (real === undefined) {
		return stationRefusalOf({
			refusal: 'hooks-folder-unreadable',
			values: { worktree, why: `${folder} has no real path` },
		})
	}
	return [folder, real]
}

/** A name as a file system that folds case, compatibility forms and ignored code points reads it. */
function foldedOf(name: string): string {
	return name.replace(PROTECTED_IGNORED_CODE_POINTS, '').normalize('NFKC').toLowerCase()
}

/** The folded names of `path` under `root`; undefined when it is not under it. */
function namesUnderOf(params: { root: string; path: string }): readonly string[] | undefined {
	const inner = relative(params.root, params.path)
	if (inner === '') return []
	if (inner === '..' || inner.startsWith(`..${sep}`) || isAbsolute(inner)) return undefined
	return inner.split(PATH_SEPARATORS[sep]).map(foldedOf)
}

function startsWithNames(params: { names: readonly string[]; start: readonly string[] }): boolean {
	const { names, start } = params
	return start.every((name, position) => names[position] === name)
}

/** The names of a protected folder under the worktree; a folder that holds the worktree covers all of it. */
function folderNamesOf(params: {
	roots: readonly string[]
	folder: string
}): readonly (readonly string[])[] {
	const { roots, folder } = params
	return roots.flatMap(function namesOf(root) {
		if (namesUnderOf({ root: folder, path: root }) !== undefined) return [[]]
		const names = namesUnderOf({ root, path: folder })
		return names === undefined ? [] : [names]
	})
}

/** Whether a path is a protected one, lies under one or lies above one. */
function isProtectedName(params: {
	names: readonly string[]
	folders: readonly (readonly string[])[]
}): boolean {
	const { names, folders } = params
	if (names.some((name) => PROTECTED_ANYWHERE_NAMES.includes(name))) return true
	if (names.at(-1) === PROTECTED_LAST_NAME) return true
	if (folders.some((folder) => startsWithNames({ names, start: folder }))) return true

	const ownPaths = [...PROTECTED_ANYWHERE_NAMES, PROTECTED_LAST_NAME].map((name) => [name])
	return [...folders, ...ownPaths].some((path) => startsWithNames({ names: path, start: names }))
}

/** A path as written, as it resolves, and with its parent resolved: a delete or move of a link acts on the link. */
function spellingsOf(params: {
	path: string
	resolve: (path: string) => string | undefined
}): readonly string[] {
	const { path, resolve } = params
	const parent = resolve(dirname(path))
	const entry = parent === undefined ? path : join(parent, basename(path))
	return [path, resolve(path) ?? path, entry]
}

/** Whether any spelling of any path is protected under either spelling of the worktree. */
function isProtected(params: {
	paths: readonly string[]
	worktree: string
	protectedFolders: readonly string[]
	resolve: (path: string) => string | undefined
}): boolean {
	const { paths, worktree, protectedFolders, resolve } = params
	const roots = [worktree, insidePathOf({ path: worktree }) ?? worktree]
	const folders = protectedFolders.flatMap((folder) => folderNamesOf({ roots, folder }))

	return paths.some(function isProtectedPath(path) {
		return spellingsOf({ path, resolve }).some((spelling) =>
			roots.some(function isProtectedUnder(root) {
				const names = namesUnderOf({ root, path: spelling })
				return names !== undefined && isProtectedName({ names, folders })
			}),
		)
	})
}

/** What a name is, a link not followed; only a name that is not there is `missing`. */
function entryKindOf(path: string): 'file' | 'missing' | 'other' {
	try {
		return lstatSync(path).isFile() ? 'file' : 'other'
	} catch (error) {
		const { code } = error as NodeJS.ErrnoException
		return code === 'ENOENT' ? 'missing' : 'other'
	}
}

/** ACP gives locations no roles: the first must be a plain file, every later one a plain file or missing. */
function isPlainFileMove(params: { paths: readonly string[] }): boolean {
	const [source, ...targets] = params.paths
	if (source === undefined || targets.length === 0) return false
	if (entryKindOf(source) !== 'file') return false
	return targets.every((target) => entryKindOf(target) !== 'other')
}

/** The real path of an absolute path with every link resolved, or undefined when it is outside (a dangling link, a `..`, a relative path). */
export function insidePathOf(params: { path: string }): string | undefined {
	const { path } = params
	if (!isAbsolute(path)) return undefined
	// a backslash is a name's own character off win32
	const segments = path.split(PATH_SEPARATORS[sep]).filter(function isNamed(segment) {
		return segment !== '' && segment !== '.'
	})
	if (segments.includes('..')) return undefined
	let current = parse(path).root
	for (const [index, segment] of segments.entries()) {
		const next = join(current, segment)
		const stat = statOf({ path: next })
		if (stat === undefined) return join(next, ...segments.slice(index + 1))
		if (!stat.isSymbolicLink()) {
			current = next
			continue
		}
		const target = realOf({ path: next })
		if (target === undefined) return undefined
		current = target
	}
	return current
}

function insideOf(path: string): string | undefined {
	return insidePathOf({ path })
}

function statOf(params: { path: string }): { isSymbolicLink(): boolean } | undefined {
	try {
		return lstatSync(params.path)
	} catch {
		return undefined
	}
}

function realOf(params: { path: string }): string | undefined {
	try {
		return realpathSync.native(params.path)
	} catch {
		return undefined
	}
}

function kindOf(params: { request: PermissionRequest }): string | undefined {
	const { kind } = params.request.toolCall
	return typeof kind === 'string' ? kind : undefined
}

/** The paths the request names; a location with no text path is the empty path, which is outside. */
function locationsOf(params: { request: PermissionRequest }): readonly string[] {
	const { locations } = params.request.toolCall
	if (!Array.isArray(locations)) return []
	return locations.map(function pathOf(location: unknown) {
		const path =
			typeof location === 'object' && location !== null ? Reflect.get(location, 'path') : undefined
		return typeof path === 'string' ? path : ''
	})
}

function allInside(params: {
	paths: readonly string[]
	roots: readonly string[]
	resolve: (path: string) => string | undefined
}): boolean {
	const { paths, roots, resolve } = params
	if (paths.length === 0) return false
	const realRoots = roots.map(function realRootOf(root) {
		return insidePathOf({ path: root }) ?? root
	})
	return paths.every(function isInside(path) {
		const resolved = resolve(path)
		return (
			resolved !== undefined &&
			realRoots.some(function isUnder(root) {
				const inner = relative(root, resolved)
				return inner !== '..' && !inner.startsWith(`..${sep}`) && !isAbsolute(inner)
			})
		)
	})
}
