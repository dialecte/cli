import { lstatSync, realpathSync } from 'node:fs'
import { isAbsolute, join, parse, relative, sep } from 'node:path'

import {
	PATH_SEPARATORS,
	PERMISSION_FALLBACK,
	PERMISSION_RULES,
} from './permission-rule.constants.ts'

import type { PermissionRequest, PermissionRule, StationAccess } from '../runner.types.ts'

/** The rule that answers a permission request by its kind, the station's access and where its paths really are. */
export function permissionRuleOf(params: {
	access: StationAccess
	worktree: string
	lotFolder: string
	/** The path walk; defaults to `insidePathOf`. */
	resolve?: (path: string) => string | undefined
}): PermissionRule {
	const { access, worktree, lotFolder, resolve = insideOf } = params
	return function answerOf({ request }) {
		const kind = kindOf({ request })
		const cell = kind === undefined ? undefined : PERMISSION_RULES[kind]?.[access]
		if (cell === undefined) return PERMISSION_FALLBACK
		if (cell === 'allow' || cell === 'reject') return cell
		if (cell === 'ask') return PERMISSION_FALLBACK
		const roots = cell === 'allow-inside-worktree' ? [worktree] : [worktree, lotFolder]
		return allInside({ paths: locationsOf({ request }), roots, resolve })
			? 'allow'
			: PERMISSION_FALLBACK
	}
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
