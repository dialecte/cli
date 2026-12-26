/**
 * The worktrees `lot close` keeps around its final record, each with the kind of its keep: a write that fails, a lot
 * commit not known, a move that fails and a dirty tree (the kept cases of the final record tests). Real git.
 */
import { existsSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	COMMIT_NOT_KNOWN,
	FINAL_RECORD_NOT_KEPT,
} from '../../test/lot-close-final-record.constants.ts'
import {
	appendRunCardLine,
	closing,
	linkLogToNull,
	createClosableHandover,
	logLinesOf,
	logPathOf,
	logTextOf,
	makeLogReadOnly,
	putFileAtTrash,
	putFolderAtLog,
	writeHookRecord,
} from '../../test/lot-close-final-record.ts'
import { HANDOVER_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { BriefWorkspace } from '../../test/brief-workspace.types.ts'
import type { ClosableHandover } from '../../test/lot-close-final-record.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The folder the worktrees, the pool and the trash of the workspace live in (real path). */
function worktreesFolderOf(workspace: BriefWorkspace): string {
	return join(realpathSync(workspace.workspace), '.worktrees')
}

/** Root writes through a read-only file: the permission cases mean nothing there. */
const RUNS_AS_ROOT = process.getuid?.() === 0

/** The log's text, whether the worktree stands and whether a trash folder exists: what a kept close leaves as it was. */
function nothingWrittenOrMoved(lot: ClosableHandover): {
	log: string
	worktreeStays: boolean
	trash: boolean
} {
	return {
		log: logTextOf(lot.workspace),
		worktreeStays: existsSync(lot.worktree),
		trash: existsSync(join(worktreesFolderOf(lot.workspace), '_trash')),
	}
}

describe('lot close: the final record before the move', { timeout: HANDOVER_CASE_TIMEOUT }, () => {
	it('neither the hook record nor the lot\'s commit known (a foreign commit stands in its place) → kept, "the lot\'s commit is not known", nothing written, nothing moved', () => {
		const lot = createClosableHandover({
			index: '0001',
			tail: 'x',
			place: 'store',
			commit: 'foreign',
		})
		const before = nothingWrittenOrMoved(lot)

		expect(closing({ workspace: lot.workspace, names: [lot.handover] })).toMatchObject({
			exitCode: 1,
			outcomes: [
				{
					handover: lot.handover,
					kept: expect.stringContaining(COMMIT_NOT_KNOWN),
					keepKind: 'unread',
				},
			],
			calls: [],
		})

		expect(nothingWrittenOrMoved(lot)).toEqual(before)
		expect(before).toEqual({ log: '', worktreeStays: true, trash: false })
	})

	it('case 33: cards.log cannot be written (a folder stands at its path) → kept, "final record not kept: <reason>", nothing moved, no background removal', () => {
		const lot = createClosableHandover({ index: '0001', tail: 'x', place: 'store' })
		writeHookRecord({ worktree: lot.worktree, head: lot.tip })
		putFolderAtLog(lot.workspace)

		expect(closing({ workspace: lot.workspace, names: [lot.handover] })).toMatchObject({
			exitCode: 1,
			outcomes: [
				{
					handover: lot.handover,
					kept: expect.stringMatching(new RegExp(`${FINAL_RECORD_NOT_KEPT} .+`)),
					keepKind: 'failed',
				},
			],
			calls: [],
		})

		expect({
			worktreeStays: existsSync(lot.worktree),
			trash: existsSync(join(worktreesFolderOf(lot.workspace), '_trash')),
			stillAFolder: statSync(logPathOf(lot.workspace)).isDirectory(),
		}).toEqual({ worktreeStays: true, trash: false, stillAFolder: true })
	})

	it('case 33: the log is a link to /dev/null (every write succeeds, nothing reads back) → kept, "final record not kept: <reason>", nothing moved', () => {
		const lot = createClosableHandover({ index: '0001', tail: 'x', place: 'store' })
		writeHookRecord({ worktree: lot.worktree, head: lot.tip })
		linkLogToNull(lot.workspace)

		expect(closing({ workspace: lot.workspace, names: [lot.handover] })).toMatchObject({
			exitCode: 1,
			outcomes: [
				{
					handover: lot.handover,
					kept: expect.stringMatching(new RegExp(`${FINAL_RECORD_NOT_KEPT} .+`)),
					keepKind: 'failed',
				},
			],
			calls: [],
		})

		expect({
			worktreeStays: existsSync(lot.worktree),
			trash: existsSync(join(worktreesFolderOf(lot.workspace), '_trash')),
		}).toEqual({ worktreeStays: true, trash: false })
	})

	it.skipIf(RUNS_AS_ROOT)(
		'case 33: the card is kept but the removing line cannot be written (the log turned read-only after the hand-over\'s own card line) → kept, "final record not kept", nothing moved, the log as it was',
		() => {
			const lot = createClosableHandover({ index: '0001', tail: 'x', place: 'store' })
			writeHookRecord({ worktree: lot.worktree, head: lot.tip })
			appendRunCardLine({ lot, head: lot.tip })
			makeLogReadOnly(lot.workspace)
			const before = nothingWrittenOrMoved(lot)

			expect(closing({ workspace: lot.workspace, names: [lot.handover] })).toMatchObject({
				exitCode: 1,
				outcomes: [
					{
						handover: lot.handover,
						kept: expect.stringContaining(FINAL_RECORD_NOT_KEPT),
						keepKind: 'failed',
					},
				],
				calls: [],
			})

			expect(nothingWrittenOrMoved(lot)).toEqual(before)
			expect(before.log.split('\n').filter(Boolean)).toHaveLength(1)
		},
	)

	it('the move failing after the removing line (a file stands where the trash folder goes) → a removed line outcome kept with the reason, the worktree stays, the card and the intent stay in the log', () => {
		const lot = createClosableHandover({ index: '0001', tail: 'x', place: 'store' })
		writeHookRecord({ worktree: lot.worktree, head: lot.tip })
		putFileAtTrash(lot.workspace)

		expect(closing({ workspace: lot.workspace, names: [lot.handover] })).toMatchObject({
			exitCode: 1,
			outcomes: [{ handover: lot.handover, kept: expect.any(String), keepKind: 'failed' }],
		})

		const lines = logLinesOf(lot.workspace)
		expect(existsSync(lot.worktree)).toBe(true)
		expect(lines.map((line) => line.kind)).toEqual(['card', 'removing', 'removed'])
		expect(lines[2]).toMatchObject({
			kind: 'removed',
			id: lines[1].id,
			outcome: 'kept',
			reason: expect.stringMatching(/\S/),
		})
		expect(lines[2]).not.toHaveProperty('trashed')
	})

	it('a worktree kept by an existing keep rule (dirty) → no card line, no removing line, no log at all', () => {
		const lot = createClosableHandover({ index: '0001', tail: 'x', place: 'store' })
		writeHookRecord({ worktree: lot.worktree, head: lot.tip })
		// an untracked file: the worktree is dirty
		writeFileSync(join(lot.worktree, 'scratch.txt'), 'not committed\n')

		expect(closing({ workspace: lot.workspace, names: [lot.handover] })).toMatchObject({
			exitCode: 1,
			outcomes: [
				{ handover: lot.handover, kept: expect.stringContaining('dirty'), keepKind: 'ownFiles' },
			],
			calls: [],
		})

		expect({
			log: logTextOf(lot.workspace),
			logExists: existsSync(logPathOf(lot.workspace)),
		}).toEqual({
			log: '',
			logExists: false,
		})
	})

	it('two worktrees closed in one call, the first with no known commit → only the second leaves lines and moves; the first stays with its reason, nothing written for it', () => {
		const first = createClosableHandover({
			index: '0001',
			tail: 'x',
			place: 'store',
			commit: 'foreign',
		})
		const second = createClosableHandover({
			index: '0002',
			tail: 'y',
			place: 'store',
			workspace: first.workspace,
		})
		writeHookRecord({ worktree: second.worktree, head: second.tip })

		expect(
			closing({ workspace: first.workspace, names: [first.handover, second.handover] }),
		).toMatchObject({
			exitCode: 1,
			outcomes: [
				{
					handover: first.handover,
					kept: expect.stringContaining(COMMIT_NOT_KNOWN),
					keepKind: 'unread',
				},
				{ handover: second.handover, closed: true },
			],
		})

		const lines = logLinesOf(first.workspace)
		expect(lines.map((line) => line.kind)).toEqual(['card', 'removing', 'removed'])
		expect(lines.filter((line) => line.lot === first.lotName)).toEqual([])
		expect({
			firstStays: existsSync(first.worktree),
			secondGone: !existsSync(second.worktree),
		}).toEqual({
			firstStays: true,
			secondGone: true,
		})
	})
})
