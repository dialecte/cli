/** Scratch lots on a branch of `main`, each with what its `package.json` declares at the base and in the lot. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { readPackageDeclaration } from '../src/lib/tdd/package-declaration.ts'
import {
	API_PAGE,
	BASE_DIALECTE,
	LOT_DIALECTE,
	ROOT_DIALECTE,
} from './package-declaration-lot.constants.ts'
import { createScratchRepository, git, temporaryFolder, writeFiles } from './scratch-repository.ts'
import { createVitestPackage } from './scratch-vitest-package.ts'

import type { DeclarationLot } from './package-declaration-lot.types.ts'

/** A `package.json` text holding `dialecte`. */
export function manifestText(dialecte: Record<string, unknown>): string {
	return `${JSON.stringify({ name: 'demo', dialecte }, null, '\t')}\n`
}

/** A branch `lot` of a repository whose `main` holds `files`. */
export function lotBranch(params: { files: Record<string, string> }): string {
	const root = createScratchRepository(params.files)
	git({ root, args: ['checkout', '-q', '-b', 'lot'] })
	return root
}

export function commitAll(root: string): void {
	git({ root, args: ['add', '-A'] })
	git({ root, args: ['commit', '-q', '--no-verify', '-m', 'chore: a commit of the fixture'] })
}

/** A lot that replaced the base's declaration, committed or left in the worktree. */
export function editedLot(params: { committed: boolean }): DeclarationLot {
	const root = lotBranch({ files: { 'package.json': manifestText(BASE_DIALECTE) } })
	writeFiles({ root, files: { 'package.json': manifestText(LOT_DIALECTE) } })
	if (params.committed) commitAll(root)
	return { root }
}

/** The base's `package.json` does not parse; the lot repaired it. */
export function baseUnreadLot(): DeclarationLot {
	const root = lotBranch({ files: { 'package.json': '{' } })
	writeFiles({ root, files: { 'package.json': manifestText(LOT_DIALECTE) } })
	commitAll(root)
	return { root }
}

/** A package the base does not hold. */
export function newPackageLot(): DeclarationLot {
	const root = lotBranch({ files: { 'package.json': manifestText(ROOT_DIALECTE) } })
	writeFiles({ root, files: { 'packages/widget/package.json': manifestText(LOT_DIALECTE) } })
	commitAll(root)
	return { root: join(root, 'packages/widget') }
}

/** A package in a folder of the base, beside another root declaration; the lot replaced the package's. */
export function folderPackageLot(): DeclarationLot {
	const root = lotBranch({
		files: {
			'package.json': manifestText(ROOT_DIALECTE),
			'packages/widget/package.json': manifestText(BASE_DIALECTE),
			'packages/widget/skills/demo/references/api.md': API_PAGE,
		},
	})
	writeFiles({ root, files: { 'packages/widget/package.json': manifestText(LOT_DIALECTE) } })
	commitAll(root)
	return { root: join(root, 'packages/widget') }
}

/** A repository with no commit. */
export function unbornLot(): DeclarationLot {
	const root = temporaryFolder('dialecte-unborn-')
	// dialecte-allow raw-git-repository: a repository with no commit needs no identity
	git({ root, args: ['init', '-q', '-b', 'main'] })
	writeFiles({ root, files: { 'package.json': manifestText(LOT_DIALECTE) } })
	return { root }
}

/** The worktree's `package.json` does not parse. */
export function brokenWorktreeLot(): DeclarationLot {
	const root = lotBranch({ files: { 'package.json': manifestText(BASE_DIALECTE) } })
	writeFiles({ root, files: { 'package.json': '{' } })
	return { root }
}

/** The worktree names a base branch that does not exist, so the lot base cannot be resolved. */
export function unresolvedBaseLot(params: { ref?: string }): DeclarationLot {
	const root = lotBranch({ files: { 'package.json': manifestText(BASE_DIALECTE) } })
	writeFiles({
		root,
		files: { 'package.json': manifestText({ ...LOT_DIALECTE, baseBranch: 'nowhere' }) },
	})
	commitAll(root)
	return { root, ...(params.ref !== undefined && { ref: params.ref }) }
}

/** A committed edit of the declaration, read with `--base HEAD`. */
export function editedLotFromHead(): DeclarationLot {
	return { ...editedLot({ committed: true }), ref: 'HEAD' }
}

/** Names, in the worktree's `package.json` of `root`, a base branch that does not exist: the lot base cannot be resolved. */
export function unresolveBase(root: string): void {
	const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
	const dialecte = { ...manifest.dialecte, baseBranch: 'nowhere' }
	const text = `${JSON.stringify({ ...manifest, dialecte }, null, '\t')}\n`
	writeFiles({ root, files: { 'package.json': text } })
}

/** The refusal of the declaration of `root`, as its reader words it; throws when it reads. */
export function unreadTextOf(root: string): string {
	const read = readPackageDeclaration({ root })
	if (!('unread' in read)) throw new Error(`the declaration of ${root} reads`)
	return read.unread.text
}

/** A vitest package on `lot` whose base `package.json` does not parse, repaired in the work tree with `dialecte`. */
export function repairedVitestLot(params: { dialecte?: Record<string, unknown> } = {}): string {
	const root = createVitestPackage({})
	writeFiles({ root, files: { 'package.json': '{' } })
	commitAll(root)
	git({ root, args: ['checkout', '-q', '-b', 'lot'] })
	const manifest = {
		name: 'demo',
		type: 'module',
		devDependencies: { vitest: '^4.1.8' },
		...(params.dialecte && { dialecte: params.dialecte }),
	}
	writeFiles({ root, files: { 'package.json': `${JSON.stringify(manifest, null, '\t')}\n` } })
	return root
}

/** The line of the declaration of `root` saying whose counts; throws when its reader gives none. */
export function declarationNoteOf(root: string): string {
	const read = readPackageDeclaration({ root })
	if ('unread' in read || read.note === undefined)
		throw new Error(`the declaration of ${root} has no note`)
	return read.note
}
