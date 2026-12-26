/** Which line a refusal over a failed object read gets: restore, move aside, leave, or none; never "remove". */
import { spawnSync } from 'node:child_process'
import { appendFileSync, chmodSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { looseObjectOf } from '../../../test/lot-station-workspace.ts'
import { eventOf } from '../../../test/report-events.ts'
import { git, temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { addWorktree, commonGitDirOf, treeOfWorkingFiles } from '../../../test/scratch-tree.ts'
import { createLinkedTreeLot, createStationTreeLot } from '../../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { unreadRefusalLines } from './station-check.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const HEAD = 'lot station: a read failed'
const ROUTE = 'route: repair what that line names, then run this call again'
const PERMISSION =
	'git may not read what it names: restore the permissions, then run the call again'
const AT = '2026-11-12T10:00:00.000Z'
const CHANGED = 'export const a = 2\n'

type Given = {
	lot: StationLot
	problem: string
	/** The lines past head and route. */
	added: string[]
	lotFolder?: null
	root?: null
}

function moveLine(root: string, revisionId: string, file: string): string {
	const folder = `${commonGitDirOf(root)}/dialecte-damaged-objects`
	return `git calls object ${revisionId} damaged and no branch, worktree, stash or index holds it: create ${folder}/, move ${file} to ${folder}/${revisionId}, then run the call again`
}

function leaveLine(id: string, file: string): string {
	return `object ${id} (${file}) is damaged and may be needed elsewhere: leave it, send this refusal to the person who runs the lots`
}

/** An object of the lot's repository, named before anything damages it. */
function objectOf(lot: StationLot, revision: string): { id: string; file: string } {
	const root = lot.worktree
	const id = git({ root, args: ['rev-parse', revision] }).trim()
	return { id, file: looseObjectOf({ root, revision: id }) }
}

function garbage(file: string): void {
	chmodSync(file, 0o644)
	writeFileSync(file, 'garbage garbage')
}

function empty(file: string): void {
	chmodSync(file, 0o644)
	writeFileSync(file, '')
}

function lock(file: string): void {
	chmodSync(file, 0)
}

/** git's own words over a read that fails or complains, as the cli's reads name them. */
function wordsOf(lot: StationLot, args: string[]): string {
	const answer = spawnSync('git', args, { cwd: lot.worktree, encoding: 'utf8' })
	const words = answer.stderr.trim()
	if (words === '') throw new Error(`git ${args.join(' ')} said nothing`)
	return `git ${args.join(' ')} in ${lot.worktree}: ${words}`
}

function readOf(lot: StationLot, id: string): string {
	return wordsOf(lot, ['cat-file', '-p', id])
}

function walkOf(lot: StationLot, tree: string): string {
	return wordsOf(lot, ['rev-list', '--objects', '--missing=print', tree])
}

function write(lot: StationLot, file: string, text: string): void {
	writeFiles({ root: lot.worktree, files: { [file]: text } })
}

/** The tree of the worktree with `files` on top of what it holds; no ref or index reaches what is new in it. */
function treeWith(lot: StationLot, files: Record<string, string>): string {
	writeFiles({ root: lot.worktree, files })
	return treeOfWorkingFiles(lot.worktree)
}

function record(lot: StationLot, kind: string, fields: Record<string, unknown>): void {
	const event = eventOf({
		id: `ev-${kind}`,
		at: AT,
		kind,
		lot: lot.name,
		run: 'run-1',
		station: 'implementer',
		step: 1,
		...fields,
	})
	appendFileSync(lot.eventsFile, `${JSON.stringify(event)}\n`)
}

function ended(lot: StationLot, tree: string): void {
	record(lot, 'station.end', { stateTree: tree })
}

/** A branch of its own holding `tree`. */
function branchHolding(lot: StationLot, tree: string): void {
	const root = lot.worktree
	const commit = git({ root, args: ['commit-tree', tree, '-p', 'HEAD', '-m', 'held'] }).trim()
	git({ root, args: ['branch', 'held', commit] })
}

/** A lot whose last end's tree changes `src/a.ts`: its `src` subtree is reached by nothing. */
function changedEnd(lot = createStationTreeLot()) {
	const tree = treeWith(lot, { 'src/a.ts': CHANGED })
	ended(lot, tree)
	return { lot, tree, subtree: objectOf(lot, `${tree}:src`) }
}

/** `subtree` damaged, read by git's walk of `tree`; `added` is the move line unless given. */
function movable(
	params: ReturnType<typeof changedEnd>,
	damage: (file: string) => void = garbage,
): Given {
	const { lot, tree, subtree } = params
	damage(subtree.file)
	const added = [moveLine(lot.worktree, subtree.id, subtree.file)]
	return { lot, problem: walkOf(lot, tree), added }
}

/** `object` damaged and read on its own: the answer is to leave it. */
function left(lot: StationLot, object: { id: string; file: string }): Given {
	garbage(object.file)
	return { lot, problem: readOf(lot, object.id), added: [leaveLine(object.id, object.file)] }
}

function blockedSubtreeText(): Given {
	const { lot, subtree } = changedEnd()
	lock(subtree.file)
	const stored = `.git/objects/${subtree.id.slice(0, 2)}/${subtree.id.slice(2)}`
	const problem = `error: unable to open loose object ${subtree.id}: Permission denied\nfatal: loose object ${subtree.id} (stored in ${stored}) is corrupt`
	return { lot, problem, added: [PERMISSION] }
}

function blockedSubtree(): Given {
	const { lot, subtree } = changedEnd()
	lock(subtree.file)
	return { lot, problem: readOf(lot, subtree.id), added: [PERMISSION] }
}

function garbageRoot(): Given {
	const { lot, tree } = changedEnd()
	const root = objectOf(lot, tree)
	garbage(root.file)
	const added = [moveLine(lot.worktree, root.id, root.file)]
	return { lot, problem: readOf(lot, root.id), added }
}

function startOnly(): Given {
	const lot = createStationTreeLot()
	const tree = treeWith(lot, { 'src/a.ts': CHANGED })
	record(lot, 'station.start', { stateTree: tree })
	return movable({ lot, tree, subtree: objectOf(lot, `${tree}:src`) })
}

function generatorTree(): Given {
	const lot = createStationTreeLot()
	const before = treeOfWorkingFiles(lot.worktree)
	const after = treeWith(lot, { 'src/a.ts': CHANGED })
	record(lot, 'step.end', { generated: { before, after } })
	return movable({ lot, tree: after, subtree: objectOf(lot, `${after}:src`) })
}

function branchSubtree(): Given {
	const { lot, tree, subtree } = changedEnd()
	branchHolding(lot, tree)
	return left(lot, subtree)
}

function branchBlob(): Given {
	const { lot, tree } = changedEnd()
	const blob = objectOf(lot, `${tree}:src/a.ts`)
	branchHolding(lot, treeWith(lot, { 'src/other.ts': 'export {}\n' }))
	return left(lot, blob)
}

function taggedBlob(): Given {
	const { lot, tree } = changedEnd()
	const blob = objectOf(lot, `${tree}:src/a.ts`)
	const held = treeWith(lot, { 'src/other.ts': 'export {}\n' })
	git({ root: lot.worktree, args: ['tag', 'held', held] })
	return left(lot, blob)
}

function otherIndexBlob(): Given {
	const { lot, tree } = changedEnd()
	const second = addWorktree(lot.worktree)
	writeFiles({ root: second, files: { 'held.ts': CHANGED } })
	git({ root: second, args: ['add', 'held.ts'] })
	return left(lot, objectOf(lot, `${tree}:src/a.ts`))
}

function headSubtree(): Given {
	const lot = createStationTreeLot()
	const tree = treeWith(lot, { 'notes.md': 'end\n' })
	ended(lot, tree)
	return left(lot, objectOf(lot, `${tree}:src`))
}

function walkFails(): Given {
	const { lot, subtree } = changedEnd()
	garbage(objectOf(lot, 'HEAD:src').file)
	return left(lot, subtree)
}

function secondSubtree(): Given {
	const lot = createStationTreeLot()
	const tree = treeWith(lot, { 'docs/x.ts': 'export {}\n', 'src/a.ts': CHANGED })
	ended(lot, tree)
	const first = objectOf(lot, `${tree}:docs`)
	const second = objectOf(lot, `${tree}:src`)
	empty(first.file)
	empty(second.file)
	renameSync(first.file, join(temporaryFolder('dialecte-moved-object-'), first.id))
	const added = [moveLine(lot.worktree, second.id, second.file)]
	return { lot, problem: walkOf(lot, tree), added }
}

function stashed(): Given {
	const lot = createStationTreeLot()
	const root = lot.worktree
	write(lot, 'src/a.ts', CHANGED)
	git({ root, args: ['stash', 'push', '-q'] })
	const tree = git({ root, args: ['rev-parse', 'stash@{0}^{tree}'] }).trim()
	write(lot, 'src/a.test.ts', 'void 2\n')
	git({ root, args: ['stash', 'push', '-q'] })
	ended(lot, tree)
	return left(lot, objectOf(lot, `${tree}:src`))
}

function unrecorded(): Given {
	const { lot } = changedEnd()
	const other = treeWith(lot, { 'src/a.ts': 'export const a = 3\n' })
	const subtree = objectOf(lot, `${other}:src`)
	garbage(subtree.file)
	return { lot, problem: readOf(lot, subtree.id), added: [] }
}

function goneFile(): Given {
	const { lot, subtree } = changedEnd()
	garbage(subtree.file)
	const problem = readOf(lot, subtree.id)
	renameSync(subtree.file, join(temporaryFolder('dialecte-moved-object-'), subtree.id))
	return { lot, problem, added: [] }
}

function notOpened(): Given {
	const { lot, subtree } = changedEnd()
	garbage(subtree.file)
	const problem = `error: unable to open loose object ${subtree.id}: Too many open files\nfatal: loose object ${subtree.id} (stored in ${subtree.file}) is corrupt`
	return { lot, problem, added: [] }
}

function noId(): Given {
	const { lot, subtree } = changedEnd()
	empty(subtree.file)
	return { lot, problem: 'error: object file /nowhere is empty', added: [] }
}

function corruptPath(): Given {
	const parent = join(temporaryFolder('dialecte-unread-'), 'corrupt')
	mkdirSync(parent)
	vi.stubEnv('TMPDIR', parent)
	const { lot, tree } = changedEnd(createStationTreeLot())
	const root = objectOf(lot, tree)
	lock(root.file)
	const problem = readOf(lot, root.id)
	expect(problem).toContain('/corrupt/')
	return { lot, problem, added: [PERMISSION] }
}

function noFolder(folder: 'lotFolder' | 'root'): Given {
	return { ...movable(changedEnd()), [folder]: null, added: [] }
}

const rows: [string, () => Given][] = [
	['P1 end subtree mode 0, Linux git 2.56.1 words', blockedSubtreeText],
	['P2 end subtree mode 0, local git', blockedSubtree],
	['D1 end subtree garbage', () => movable(changedEnd())],
	['D2 end root tree garbage', garbageRoot],
	['D3 end subtree emptied', () => movable(changedEnd(), empty)],
	['D4 no end yet, the start subtree damaged', startOnly],
	['D5 linked worktree', () => movable(changedEnd(createLinkedTreeLot()))],
	['D6 a generator run tree', generatorTree],
	['D7 two subtrees emptied, the first moved', secondSubtree],
	['L1 subtree also held by another branch', branchSubtree],
	['L2 blob also held by another branch', branchBlob],
	['L3 blob held by another worktree index', otherIndexBlob],
	['L4 subtree shared by HEAD and the end', headSubtree],
	['L5 another reachable tree damaged', walkFails],
	['L6 tree held only by stash@{1}', stashed],
	['L7 blob held only by a tag', taggedBlob],
	['N1 damaged object of no recorded tree', unrecorded],
	['N2 git could not open the object, no permission word', notOpened],
	['N3 worktree path holding "corrupt"', corruptPath],
	['N4 no object id in git words', noId],
	['P3 no lot folder, permission', () => ({ ...blockedSubtreeText(), lotFolder: null })],
	['N7 damaged file moved since the read', goneFile],
	['N5 no lot folder', () => noFolder('lotFolder')],
	['N6 no git folder', () => noFolder('root')],
]

describe('unreadRefusalLines', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(rows)('%s', (_name, given) => {
		const { lot, problem, added, ...folders } = given()

		const lines = unreadRefusalLines({
			head: HEAD,
			route: ROUTE,
			problem,
			lotFolder: lot.lotFolder,
			root: lot.worktree,
			...folders,
		})

		expect(lines).toEqual([HEAD, ROUTE, ...added])
	})
})
