/**
 * `judgedKeyOf`: one key over the lot base, the gate base, the base branch tip's hook list, the linked `file:` folders
 * and the running cli's version; no key when one cannot be read.
 */
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeStoreLot } from '../../../test/brief-workspace.ts'
import { linkLot } from '../../../test/lot-stores.ts'
import { PARENT_BRANCH, PARENT_LOT_NAME } from '../../../test/rules-lot-worktree.constants.ts'
import { commitFiles } from '../../../test/rules-lot-worktree.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../../test/scratch-checks.constants.ts'
import { git, writeFiles } from '../../../test/scratch-repository.ts'
import { createStepLot } from '../../../test/step-events-lot.ts'
import { judgedKeyOf } from './judged-key.ts'
import { STACK_FILE, STACK_SCHEMA } from './stack.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StepLot } from '../../../test/step-events-lot.types.ts'

const { cli } = vi.hoisted(() => ({
	cli: { version: undefined as string | undefined },
}))

vi.mock('../read-cli-version.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../read-cli-version.ts')>()
	return {
		...actual,
		readCliVersion: (params?: { startFolder?: string }) =>
			cli.version ?? actual.readCliVersion(params),
	}
})

afterEach(function restoreEnvironment() {
	cli.version = undefined
	vi.unstubAllEnvs()
})

const SHA256 = /^[0-9a-f]{64}$/

function manifest(params: { hook?: string; dependency?: string } = {}): string {
	return `${JSON.stringify({
		name: 'demo',
		devDependencies: { dep: params.dependency ?? 'file:../dep' },
		dialecte: {
			gate: { hook: [{ name: 'check', run: params.hook ?? 'echo one' }] },
		},
	})}\n`
}

/** A lot and its worktree, the package linking a `file:` folder beside the worktree. */
function keyedLot(params: { dependency?: string } = {}): StepLot {
	const lot = createStepLot({ files: { 'package.json': manifest(params) } })
	linkLot({ worktree: lot.worktree, lotFolder: lot.lotFolder })
	writeFiles({
		root: join(lot.worktree, '..', 'dep'),
		files: { 'package.json': '{"name":"dep"}\n', 'index.js': 'export {}\n' },
	})
	return lot
}

/** A keyed lot whose worktree holds the two commits of an open parent lot's branch, not yet stacked on it. */
function parentedLot(): StepLot {
	const lot = keyedLot()
	const root = lot.workspace.repository
	git({ root, args: ['switch', '-q', '-c', PARENT_BRANCH] })
	commitFiles({ root, files: { 'src/first.ts': 'export {}\n' }, message: 'feat: first' })
	commitFiles({ root, files: { 'src/second.ts': 'export {}\n' }, message: 'feat: second' })
	git({ root, args: ['switch', '-q', 'main'] })
	git({ root: lot.worktree, args: ['merge', '-q', '--ff-only', PARENT_BRANCH] })
	writeStoreLot({
		workspace: lot.workspace,
		name: PARENT_LOT_NAME,
		scope: ['src/'],
		branch: PARENT_BRANCH,
		repository: root,
	})
	return lot
}

/** Records the lot as started on the parent: its lot base moves to the parent's tip, its gate base stays on main. */
function stackOnParent(lot: StepLot): void {
	writeFileSync(
		join(lot.lotFolder, STACK_FILE),
		`${JSON.stringify({ schema: STACK_SCHEMA, parent: PARENT_LOT_NAME })}\n`,
	)
}

function stackedLot(): StepLot {
	const lot = parentedLot()
	stackOnParent(lot)
	return lot
}

type Row = {
	label: string
	lot: () => StepLot
	change: (lot: StepLot) => void
}

/** Whether the first key reads, and whether the key after `change` reads and equals it. */
function keysAround(row: Row) {
	const lot = row.lot()
	const before = judgedKeyOf({ root: lot.worktree })
	row.change(lot)
	const after = judgedKeyOf({ root: lot.worktree })
	return {
		keyed: SHA256.test(before ?? ''),
		after: SHA256.test(after ?? ''),
		same: before === after,
	}
}

const CHANGED_ROWS: Row[] = [
	{
		label: 'K1: the base branch tip changes its hook list, the lot base equal',
		lot: keyedLot,
		change: (lot) =>
			commitFiles({
				root: lot.workspace.repository,
				files: { 'package.json': manifest({ hook: 'echo two' }) },
				message: 'chore: hook',
			}),
	},
	{
		label: 'K2: a file of a file: dependency folder changes',
		lot: keyedLot,
		change: (lot) =>
			writeFiles({
				root: join(lot.worktree, '..', 'dep'),
				files: { 'index.js': 'export const longer = true\n' },
			}),
	},
	{
		label: 'K3: the lot base changes',
		lot: parentedLot,
		change: stackOnParent,
	},
	{
		label: 'K3: the cli version changes',
		lot: keyedLot,
		change: () => {
			cli.version = '999.0.0'
		},
	},
	{
		label: "the hooks' gate base changes while the lot base stays (a stacked lot)",
		lot: stackedLot,
		change: (lot) =>
			git({
				root: lot.workspace.repository,
				args: ['update-ref', 'refs/heads/main', `${PARENT_BRANCH}~1`],
			}),
	},
]

const UNREADABLE_ROWS: Row[] = [
	{
		label: 'K4: the lot base',
		lot: keyedLot,
		change: (lot) => writeFileSync(join(lot.lotFolder, STACK_FILE), '{ torn'),
	},
	{
		label: "K4: the base branch tip's hook list",
		lot: keyedLot,
		change: (lot) =>
			commitFiles({
				root: lot.workspace.repository,
				files: { 'package.json': '{ torn' },
				message: 'chore: torn',
			}),
	},
	{
		label: 'K4: a linked folder',
		lot: keyedLot,
		change: (lot) => {
			const dependency = join(lot.worktree, '..', 'dep')
			rmSync(dependency, { recursive: true })
			writeFileSync(dependency, 'not a folder\n')
		},
	},
]

/** `keysAround(row)`, the call made inside an assertion. */
function assertedKeys(row: Row) {
	let seen: unknown

	expect(() => {
		seen = keysAround(row)
	}).not.toThrow()

	return seen
}

describe('judgedKeyOf', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('nothing changes → the same key', () => {
		expect(assertedKeys({ label: '', lot: keyedLot, change: () => undefined })).toStrictEqual({
			keyed: true,
			after: true,
			same: true,
		})
	})

	it.each(CHANGED_ROWS)('$label → another key', (row) => {
		expect(assertedKeys(row)).toStrictEqual({
			keyed: true,
			after: true,
			same: false,
		})
	})

	it.each(UNREADABLE_ROWS)('$label cannot be read → no key', (row) => {
		expect(assertedKeys(row)).toStrictEqual({
			keyed: true,
			after: false,
			same: false,
		})
	})
})
