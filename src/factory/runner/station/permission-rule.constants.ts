import type { StationAccess } from '../runner.types.ts'
import type { PermissionCell } from './permission-rule.types.ts'

const THINK: Record<StationAccess, PermissionCell> = {
	read: 'allow',
	review: 'allow',
	edit: 'allow',
}
const LOOK: Record<StationAccess, PermissionCell> = {
	read: 'allow-inside-worktree-or-lot',
	review: 'allow-inside-worktree-or-lot',
	edit: 'allow-inside-worktree-or-lot',
}
const CHANGE: Record<StationAccess, PermissionCell> = {
	read: 'reject',
	review: 'reject',
	edit: 'allow-inside-worktree',
}

/** The cell of each ACP `toolCall.kind` by the station's access; a kind not listed, or none, is `PERMISSION_FALLBACK` (fail closed). */
export const PERMISSION_RULES: Readonly<Record<string, Record<StationAccess, PermissionCell>>> = {
	think: THINK,
	read: LOOK,
	search: LOOK,
	edit: CHANGE,
	delete: CHANGE,
	move: CHANGE,
}

/** The answer for `execute`, any other kind, and a path-bound cell whose paths are not all inside: a person decides. */
export const PERMISSION_FALLBACK = 'ask'

/** What splits a path into its names, by the platform's separator: win32 takes both, others the slash alone. */
export const PATH_SEPARATORS: Readonly<Record<'/' | '\\', RegExp>> = {
	'/': /\//u,
	'\\': /[\\/]/u,
}
