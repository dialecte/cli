/** The link layouts of the protected path cases, and the cases on them. */
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

import { expect } from 'vitest'

import type { MoveCase } from './command-kit.ts'

/** Real folders, then links made in order, all relative to the worktree. */
export type Layout = {
	folders?: readonly string[]
	/** Empty files, made after the folders. */
	files?: readonly string[]
	/** The link targets are written as given, relative to the link's folder. */
	isRelative?: boolean
	/** The link targets name the worktree folder in capitals. */
	isTargetOtherCase?: boolean
	links?: readonly (readonly [link: string, target: string])[]
	/** The worktree is reached through a link to the folder above it. */
	isReachedFromAbove?: boolean
}

export const LINKED_TWICE: Layout = {
	folders: ['tools/husky', 'tools/hooks'],
	links: [
		['.husky', 'tools/husky'],
		['tools/husky/_', 'tools/hooks'],
	],
}

export const LINKED_IN_OTHER_CASE: Layout = {
	folders: ['tools/hooks'],
	links: [['.husky/_', 'tools/hooks']],
	isTargetOtherCase: true,
}

/** Three links, each in a folder of its own, to a real folder. */
const CHAIN_OF_THREE: Layout = {
	folders: ['l3/c'],
	links: [
		['.husky/_', 'l1/a'],
		['l1/a', 'l2/b'],
		['l2/b', 'l3/c'],
	],
}

const LINK_LOOP: Layout = {
	links: [
		['.husky', 'other'],
		['other', '.husky'],
	],
}

function linkedRowsOf(params: {
	layout: Layout
	answer: unknown
	rows: readonly (readonly [name: string, kind: string, ...paths: string[]])[]
}): readonly MoveCase[] {
	const { layout, answer, rows } = params
	return rows.map(([name, kind, ...paths]) => ({ name, kind, paths, answer, layout }))
}

/** Refused, the line naming what `named` matches. */
function unreadableOf(named: RegExp) {
	return expect.objectContaining({
		refusal: 'hooks-folder-unreadable',
		line: expect.stringMatching(named),
	})
}

const LINKED_BY_RELATIVE_TARGETS: Layout = {
	folders: ['tools/husky', 'tools/hooks'],
	links: [
		['.husky', 'tools/husky'],
		['tools/husky/_', '../hooks'],
	],
	isRelative: true,
}

export function linkCasesOf(params: { held: unknown; allowed: unknown }): readonly MoveCase[] {
	const { held, allowed } = params
	return [
		...linkedRowsOf({
			layout: LINKED_BY_RELATIVE_TARGETS,
			answer: held,
			rows: [
				['relative links, a delete of the parent target', 'delete', 'tools/husky'],
				['relative links, a delete of the middle link', 'delete', 'tools/husky/_'],
			],
		}),
		...linkedRowsOf({
			layout: { folders: ['src'], files: ['src/npmrc'], links: [['.npmrc', 'src/npmrc']] },
			answer: held,
			rows: [['a linked .npmrc, an edit of its target', 'edit', 'src/npmrc']],
		}),
		...linkedRowsOf({
			layout: { folders: ['deps'], links: [['node_modules', 'deps']] },
			answer: held,
			rows: [
				['a linked node_modules, an edit under its target', 'edit', 'deps/x'],
				['a linked node_modules, a delete of its target', 'delete', 'deps'],
			],
		}),
		...linkedRowsOf({
			layout: LINKED_TWICE,
			answer: held,
			rows: [
				['under two nested links, a delete of the parent target', 'delete', 'tools/husky'],
				['under two nested links, a move from the parent target', 'move', 'tools/husky', 'new'],
				['under two nested links, an edit of the parent target', 'edit', 'tools/husky'],
				['under two nested links, an edit under the parent target', 'edit', 'tools/husky/_/x'],
			],
		}),
		...linkedRowsOf({
			layout: CHAIN_OF_THREE,
			answer: held,
			rows: [
				['a chain of three, a delete of the first link', 'delete', 'l1/a'],
				['a chain of three, a delete of the folder of the first link', 'delete', 'l1'],
				['a chain of three, a delete of the second link', 'delete', 'l2/b'],
				['a chain of three, a delete of the folder of the second link', 'delete', 'l2'],
				['a chain of three, a delete of the last target', 'delete', 'l3/c'],
				['a chain of three, a delete of the folder of the last target', 'delete', 'l3'],
			],
		}),
		...linkedRowsOf({
			layout: LINK_LOOP,
			answer: unreadableOf(/could not be read/u),
			rows: [['a loop of links on the hooks path -> refused', 'edit', 'src/x.ts']],
		}),
		...linkedRowsOf({
			layout: { links: [['.npmrc', 'missing']] },
			answer: unreadableOf(/\/real\/\.npmrc/u),
			rows: [['a dangling .npmrc of the worktree -> refused, named', 'edit', 'src/x.ts']],
		}),
		...linkedRowsOf({
			layout: { isReachedFromAbove: true },
			answer: allowed,
			rows: [['a worktree reached through a link above it, a source file', 'edit', 'src/x.ts']],
		}),
	]
}

/** Makes the folders and links of a layout, and gives the path the worktree is reached by. */
export function laidOutOf(params: { worktree: string; layout: Layout }): string {
	const { worktree, layout } = params
	const { folders = [], files = [], links = [] } = layout
	const { isRelative = false, isTargetOtherCase = false, isReachedFromAbove = false } = layout
	const targetRoot = isTargetOtherCase
		? join(dirname(worktree), basename(worktree).toUpperCase())
		: worktree
	for (const folder of folders) mkdirSync(join(worktree, folder), { recursive: true })
	for (const file of files) writeFileSync(join(worktree, file), '')
	for (const [link, target] of links) {
		mkdirSync(dirname(join(worktree, link)), { recursive: true })
		symlinkSync(isRelative ? target : join(targetRoot, target), join(worktree, link))
	}
	if (!isReachedFromAbove) return worktree
	const above = `${dirname(worktree)}-above`
	symlinkSync(dirname(worktree), above)
	return join(above, basename(worktree))
}
