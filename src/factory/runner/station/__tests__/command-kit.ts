/** Shared by the command cases: a request input, a worktree and lot folder as text, and the injected checks. */
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	realpathSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { commandDecisionOf } from '../command-decision.ts'
import { permissionRuleOf, protectedFoldersOf } from '../permission-rule.ts'
import { LINKED_IN_OTHER_CASE, LINKED_TWICE, laidOutOf, linkCasesOf } from './link-kit.ts'

import { expect, onTestFinished } from 'vitest'

import type { PermissionRequest, StationAccess } from '../../runner.types.ts'
import type { RunnableStation } from '../station-run.types.ts'
import type { Layout } from './link-kit.ts'

/** Not on disk: the cases that use these inject every check. */
export const WORKTREE = '/work/tree'
export const LOT_FOLDER = '/work/lot'

/** The names under the worktree that the injected `exists` answers for. */
export const EXISTING_NAMES = ['src', 'src/a.txt', 'README.md', 'main..there']

/** The input of a shell command request, with the description an agent sends beside it. */
export function rawInputOf(command: unknown): Record<string, unknown> {
	return { command, description: 'a command' }
}

/** Inside by text alone: under one of the two folders, with no `..` segment. */
export function isInsideFolders(path: string): boolean {
	if (path.split('/').includes('..')) return false
	return [WORKTREE, LOT_FOLDER].some(function isUnder(folder) {
		return path === folder || path.startsWith(`${folder}/`)
	})
}

export function existsInWorktree(path: string): boolean {
	return EXISTING_NAMES.some(function isThatName(name) {
		return path === `${WORKTREE}/${name}`
	})
}

/** The decision of a station, every check injected. */
export function decisionOf(params: { rawInput: unknown; station?: RunnableStation }) {
	const { rawInput, station = 'reviewer' } = params
	return commandDecisionOf({
		station,
		rawInput,
		worktree: WORKTREE,
		isInside: isInsideFolders,
		exists: existsInWorktree,
	})
}

/** The paths handed to `isInside`, all taken as inside, for one command. */
export function pathsCheckedFor(command: string): string[] {
	const checked: string[] = []
	commandDecisionOf({
		station: 'reviewer',
		rawInput: rawInputOf(command),
		worktree: WORKTREE,
		isInside: function record(path) {
			checked.push(path)
			return true
		},
		exists: existsInWorktree,
	})
	return checked
}

/** The parameters of an edit station's permission rule with no protected folder. */
export const EDITING = { access: 'edit', station: 'test-writer', protectedFolders: [] } as const

/** A permission request of a kind, naming the paths as its locations. */
export function requestOf(params: { kind?: string; locations?: string[] }): PermissionRequest {
	const { kind, locations } = params
	return {
		sessionId: 'session-a',
		toolCall: {
			title: 'a tool',
			...(kind !== undefined && { kind }),
			...(locations !== undefined && { locations: locations.map((path) => ({ path })) }),
		},
		options: [],
	}
}

/** A new worktree under `base` with a link to it beside it. */
export function linkedWorktreeOf(base: string): { real: string; linked: string } {
	const folder = mkdtempSync(join(base, 'linked-'))
	const real = join(folder, 'real')
	const linked = join(folder, 'link')
	mkdirSync(real)
	symlinkSync(real, linked)
	return { real, linked }
}

/** What an edit station answers for a write to `path`, the protected folders as they were given to it. */
export function writeAnswerOf(params: {
	at: string
	path: string
	folders: unknown
	lotFolder: string
}) {
	const { at, path, folders, lotFolder } = params
	const protectedFolders = folders as readonly string[]
	const rule = permissionRuleOf({ ...EDITING, protectedFolders, worktree: at, lotFolder })
	return rule({ request: requestOf({ kind: 'edit', locations: [path] }) })
}

/** The parameters of a review station's permission rule with no protected folder. */
export const REVIEWING = { access: 'review', station: 'reviewer', protectedFolders: [] } as const

export const ALLOW = { decision: 'allow' }
export const HELD = { decision: 'ask', because: 'protected-path' }

/** The other ends of the code point ranges git ignores in a name. */
export const IGNORED_POINTS = ['\u200f', '\u202a', '\u202e', '\u206a', '\u206f', '\ufeff']

/** A new worktree under `base` where `link` is a link to `target`, which holds a `src/npmrc` file and a `deps` folder. */
export function namedLinkWorktreeOf(params: {
	base: string
	link: string
	target: string
}): string {
	const { base, link, target } = params
	const { real } = linkedWorktreeOf(base)
	mkdirSync(join(real, 'deps'))
	mkdirSync(join(real, 'src'))
	writeFileSync(join(real, 'src', 'npmrc'), '')
	symlinkSync(join(real, target), join(real, link))
	return real
}

/** The real folders of the permission rule cases: a worktree with a link and a dangling link out, a lot folder, a folder outside. */
export function permissionFoldersOf(): {
	base: string
	worktree: string
	lotFolder: string
	elsewhere: string
} {
	const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'dialecte-permission-rule-')))
	const worktree = join(base, 'worktree')
	const lotFolder = join(base, 'lot')
	const elsewhere = join(base, 'elsewhere')
	for (const folder of [join(worktree, 'src'), lotFolder, elsewhere]) {
		mkdirSync(folder, { recursive: true })
	}
	writeFileSync(join(elsewhere, 'secret.txt'), 'secret')
	symlinkSync(elsewhere, join(worktree, 'link'))
	symlinkSync(join(elsewhere, 'missing'), join(worktree, 'dangling'))
	return { base, worktree, lotFolder, elsewhere }
}

export const ACCESSES: StationAccess[] = ['read', 'review', 'edit']

/** One write on a worktree of `moveWorktreeOf`, its paths relative to it (`''` is the worktree itself). */
export type MoveCase = {
	name: string
	kind: string
	paths: readonly string[]
	answer: unknown
	/** The hooks folder `.husky/_` is made before the request. */
	isHooked?: boolean
	/** The folder `locked` loses its search permission. */
	isLocked?: boolean
	/** The protected folders in place of the hooks folder: none, one outside, or one in another case. */
	folders?: keyof typeof GIVEN_FOLDERS
	/** Links made in the worktree; the protected folders are then those `protectedFoldersOf` gives for `.husky/_`. */
	layout?: Layout
}

function heldCaseOf(params: {
	name: string
	kind: string
	paths: readonly string[]
	isHooked?: boolean
}): MoveCase {
	const { isHooked = false } = params
	return { ...params, answer: HELD, isHooked }
}

/** Protected folders given as text, beside the worktree `made`, whose folder is named `real`. */
const GIVEN_FOLDERS = {
	none: () => [],
	outside: (made: string) => [join(dirname(dirname(made)), 'elsewhere', 'hooks')],
	'other-case': (made: string) => [join(dirname(made), 'REAL', 'tools', 'hooks')],
	'other-case-above': (made: string) => [join(dirname(made), 'REAL')],
}

/** A link's target in another case only resolves on a disk that folds case. */
const IS_CASE_FOLDING_DISK = existsSync(import.meta.dirname.toUpperCase())

const OTHER_CASE_CASES: readonly MoveCase[] = [
	{
		...heldCaseOf({
			name: 'an edit under a hooks folder spelled in another case',
			kind: 'edit',
			paths: ['tools/hooks/post-index-change'],
		}),
		folders: 'other-case',
	},
	{
		...heldCaseOf({
			name: 'an edit under a folder holding the worktree, spelled in another case',
			kind: 'edit',
			paths: ['a.txt'],
		}),
		folders: 'other-case-above',
	},
	...(IS_CASE_FOLDING_DISK
		? [
				{
					...heldCaseOf({
						name: 'an edit under a linked hooks folder, its target in another case',
						kind: 'edit',
						paths: ['tools/hooks/post-index-change'],
					}),
					layout: LINKED_IN_OTHER_CASE,
				},
			]
		: []),
]

export const ABOVE_AND_MOVE_CASES: readonly MoveCase[] = [
	heldCaseOf({
		name: 'an edit of the folder above the hooks one, not made yet',
		kind: 'edit',
		paths: ['.husky'],
	}),
	heldCaseOf({
		name: 'a move onto the folder above the hooks one, not made yet',
		kind: 'move',
		paths: ['a.txt', '.husky'],
	}),
	heldCaseOf({
		name: 'a delete of the folder above the hooks one',
		kind: 'delete',
		paths: ['.husky'],
		isHooked: true,
	}),
	heldCaseOf({
		name: 'a delete of that folder in capitals',
		kind: 'delete',
		paths: ['.HUSKY'],
		isHooked: true,
	}),
	heldCaseOf({
		name: 'a delete of that folder by a linked parent',
		kind: 'delete',
		paths: ['self/.husky'],
		isHooked: true,
	}),
	heldCaseOf({ name: 'an edit of the worktree folder itself', kind: 'edit', paths: [''] }),
	heldCaseOf({ name: 'a delete of the worktree folder itself', kind: 'delete', paths: [''] }),
	heldCaseOf({
		name: 'a move of a folder holding .npmrc',
		kind: 'move',
		paths: ['pkg', 'pkg-new'],
	}),
	heldCaseOf({ name: 'a move with a folder as the target', kind: 'move', paths: ['a.txt', 'src'] }),
	heldCaseOf({
		name: 'a move with a missing source',
		kind: 'move',
		paths: ['missing.txt', 'new.txt'],
	}),
	heldCaseOf({
		name: 'a move with a source that is a link',
		kind: 'move',
		paths: ['alink', 'new.txt'],
	}),
	heldCaseOf({
		name: 'a move with a later location that is a link',
		kind: 'move',
		paths: ['a.txt', 'alink'],
	}),
	heldCaseOf({
		name: 'a move with a third location that is a link',
		kind: 'move',
		paths: ['a.txt', 'new.txt', 'alink'],
	}),
	heldCaseOf({ name: 'a move naming one plain file only', kind: 'move', paths: ['a.txt'] }),
	heldCaseOf({
		name: 'a move of a .npmrc to a new name',
		kind: 'move',
		paths: ['pkg/.npmrc', 'new.txt'],
	}),
	heldCaseOf({
		name: 'a move of a plain file onto a .npmrc',
		kind: 'move',
		paths: ['a.txt', 'pkg/.npmrc'],
	}),
	heldCaseOf({
		name: 'a delete of the hooks folder itself',
		kind: 'delete',
		paths: ['.husky/_'],
		isHooked: true,
	}),
	{
		...heldCaseOf({
			name: 'a delete of the worktree, no folder given',
			kind: 'delete',
			paths: [''],
		}),
		folders: 'none',
	},
	{
		...heldCaseOf({
			name: 'a delete of the worktree, the hooks folder outside it',
			kind: 'delete',
			paths: [''],
		}),
		folders: 'outside',
	},
	{
		...heldCaseOf({
			name: 'a delete of a twice linked hooks parent by a linked parent',
			kind: 'delete',
			paths: ['self/.husky'],
		}),
		layout: LINKED_TWICE,
	},
	{
		name: 'a move with no location',
		kind: 'move',
		paths: [],
		answer: expect.objectContaining({ decision: 'ask' }),
	},
	{
		name: 'a move of a plain file to a new name',
		kind: 'move',
		paths: ['a.txt', 'src/new.txt'],
		answer: ALLOW,
	},
	{
		name: 'a move of a plain file onto a plain file',
		kind: 'move',
		paths: ['a.txt', 'b.txt'],
		answer: ALLOW,
	},
	...linkCasesOf({ held: HELD, allowed: ALLOW }),
	...OTHER_CASE_CASES,
]

export const LOCKED_MOVE_CASES: readonly MoveCase[] = [
	{
		name: 'a move with a location that cannot be looked at',
		kind: 'move',
		paths: ['a.txt', 'locked/new.txt'],
		answer: HELD,
		isLocked: true,
	},
]

/** A new real worktree under `base` with plain files, a folder holding `.npmrc`, a link to a file and one to itself. */
function moveWorktreeOf(base: string): string {
	const { real } = linkedWorktreeOf(base)
	for (const folder of ['src', 'pkg', 'locked']) mkdirSync(join(real, folder))
	for (const file of ['a.txt', 'b.txt', 'pkg/.npmrc']) writeFileSync(join(real, file), '')
	symlinkSync(join(real, 'a.txt'), join(real, 'alink'))
	symlinkSync(real, join(real, 'self'))
	return real
}

/** What an edit station with the hooks folder `.husky/_` answers for the case's request, or why it has no rule. */
export function moveAnswerOf(params: MoveCase & { base: string; lotFolder: string }) {
	const { base, lotFolder, kind, paths, isHooked, isLocked, folders, layout } = params
	const made = moveWorktreeOf(base)
	if (isHooked) mkdirSync(join(made, '.husky', '_'), { recursive: true })
	if (isLocked) {
		chmodSync(join(made, 'locked'), 0o000)
		onTestFinished(() => chmodSync(join(made, 'locked'), 0o700))
	}
	const worktree = layout === undefined ? made : laidOutOf({ worktree: made, layout })
	const hooks = join(worktree, '.husky', '_')
	let protectedFolders = folders === undefined ? [hooks] : GIVEN_FOLDERS[folders](made)
	if (layout !== undefined) {
		const listed = protectedFoldersOf({ worktree, hooksFolderAt: () => hooks })
		if ('refusal' in listed) return listed
		protectedFolders = [...listed]
	}
	const rule = permissionRuleOf({ ...EDITING, protectedFolders, worktree, lotFolder })
	const locations = paths.map((path) => (path === '' ? worktree : `${worktree}/${path}`))
	return rule({ request: requestOf({ kind, locations }) })
}
