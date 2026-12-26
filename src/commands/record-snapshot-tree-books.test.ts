/**
 * `lot snapshot` of a store lot while uncommitted test code or production changed after the last station end, outside
 * any station (G1-TE): refused with exit 2 and nothing written in the lot folder, the lines naming the end, each file
 * with its kind, the route and the station that writes each kind; a merge or a rebase in progress is refused with its
 * own line, and a git read of the end tree that fails stops the snapshot. A round is taken when nothing changed or the
 * lot has no end; the open edit station's refusal comes first.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { eventsOf, recordWalkUpTo, station } from '../../test/lot-station-workspace.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { stampLastEndTree } from '../../test/station-end-tree.ts'
import {
	anchorEndInLinked,
	commitOnBranch,
	createBriefTreeLot,
	createLinkedTreeLot,
	overwrite,
	recordAnchorEnd,
	recordTestWriterEnd,
	reviewerRoundOne,
	snapshotLot,
	snapshotMidMergeLine,
	treeBookLines,
} from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Refused = {
	name: string
	/** Makes the Given: the anchor end and the changes after it. */
	given: (lot: StationLot) => void
	round: number
	exitCode: number
	/** The whole answer the verb must give. */
	output: (lot: StationLot) => string
}

type Taken = {
	name: string
	given: (lot: StationLot) => void
}

function modifyA(lot: StationLot): void {
	overwrite({ lot, file: 'src/a.ts', text: 'export const a = 2\n' })
}

/** The names the lot folder holds, sorted, and the text of its risk lines ('' when there are none). */
function folderOf(lot: StationLot): { names: string[]; risk: string } {
	const risk = join(lot.lotFolder, 'risk.jsonl')
	return {
		names: readdirSync(lot.lotFolder).sort(),
		risk: existsSync(risk) ? readFileSync(risk, 'utf8') : '',
	}
}

/** The line of the open edit station: the run and `at` of the last start of the lot. */
function openEditLineOf(lot: StationLot): string {
	const starts = eventsOf(lot).filter((event) => event.kind === 'station.start')
	const { run, at } = starts[starts.length - 1] as unknown as { run: string; at: string }
	return `lot snapshot: the implementer station of ${lot.name} is open (run ${run}, started ${at}): end it first: dialecte lot station ${lot.name} end implementer --run ${run}`
}

const refused: Refused[] = [
	{
		name: 'S1: src/a.ts modified after the end, round 1 → refused, production src/a.ts, the implementer writes it',
		given: (lot) => {
			recordTestWriterEnd({ lot })
			modifyA(lot)
		},
		round: 1,
		exitCode: 2,
		output: (lot) =>
			treeBookLines({
				lot,
				snapshotRound: 1,
				files: [{ kind: 'production', file: 'src/a.ts' }],
				writers: { production: ['implementer'] },
			}).join('\n'),
	},
	{
		name: 'S2: snapshot 1 and a reviewer end, then a new src/b.test.ts, round 2 → refused, test src/b.test.ts, the fixer writes it',
		given: (lot) => {
			reviewerRoundOne({ lot })
			writeFiles({ root: lot.worktree, files: { 'src/b.test.ts': 'export {}\n' } })
		},
		round: 2,
		exitCode: 2,
		output: (lot) =>
			treeBookLines({
				lot,
				snapshotRound: 2,
				files: [{ kind: 'test', file: 'src/b.test.ts' }],
				writers: { test: ['fixer'] },
			}).join('\n'),
	},
	{
		name: 'S8: round 1 already taken and src/a.ts modified, round 1 again → exit 1, the round-taken line only',
		given: (lot) => {
			reviewerRoundOne({ lot })
			modifyA(lot)
		},
		round: 1,
		exitCode: 1,
		output: (lot) =>
			`lot snapshot: ${join(lot.lotFolder, 'round-1')} exists already: round 1 was taken`,
	},
	{
		name: 'S11: src/a.ts modified after the end, round 3 beyond the cap with no go-ahead → refused, the tree books first',
		given: (lot) => {
			recordTestWriterEnd({ lot })
			modifyA(lot)
		},
		round: 3,
		exitCode: 2,
		output: (lot) =>
			treeBookLines({
				lot,
				snapshotRound: 3,
				files: [{ kind: 'production', file: 'src/a.ts' }],
				writers: { production: ['implementer'] },
			}).join('\n'),
	},
	{
		name: 'S6: a merge of a branch changing src/a.ts in progress (no conflict), round 1 → refused, the merge line',
		given: (lot) => {
			recordTestWriterEnd({ lot })
			commitOnBranch({ lot, branch: 'other', file: 'src/a.ts', text: 'export const a = 9\n' })
			git({ root: lot.worktree, args: ['merge', '-q', '--no-commit', '--no-ff', 'other'] })
		},
		round: 1,
		exitCode: 2,
		output: (lot) => snapshotMidMergeLine({ lot, round: 1 }),
	},
	{
		name: 'S7: the end tree unreadable, round 1 → exit 1, the unread line, the verb named once',
		given: (lot) => {
			recordTestWriterEnd({ lot })
			// not an object name: `git cat-file -e` fails, where a well-formed id git does not hold is a pruned tree
			stampLastEndTree({ lot, tree: 'not-a-tree' })
		},
		round: 1,
		exitCode: 1,
		output: (lot) =>
			`lot snapshot: the files changed after the last end of ${lot.name} cannot be read: git cat-file -e not-a-tree in ${lot.worktree}`,
	},
	{
		name: 'S5: src/a.ts modified with an implementer start open, round 1 → refused, the open-edit line only',
		given: (lot) => {
			recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
			recordAnchorEnd({ lot })
			station(lot, ['start', 'implementer', '--step', '1'])
			modifyA(lot)
		},
		round: 1,
		exitCode: 2,
		output: openEditLineOf,
	},
]

const taken: Taken[] = [
	{
		name: 'S3: nothing changed after the end, round 1 → taken',
		given: (lot) => recordTestWriterEnd({ lot }),
	},
	{
		name: 'S4: no end in the lot, src/a.ts modified, round 1 → taken',
		given: modifyA,
	},
]

describe(
	'lot snapshot: files changed after the last end, outside any station (G1-TE)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(refused)('$name', (row) => {
			const lot = createBriefTreeLot()
			row.given(lot)
			const before = folderOf(lot)

			const answered: CommandResult = snapshotLot({ lot, round: row.round })

			expect({ answered, folder: folderOf(lot) }).toEqual({
				answered: { exitCode: row.exitCode, output: row.output(lot) },
				folder: before,
			})
		})

		it('src/a.ts modified after the end, a snapshot past the cap with a go-ahead → refused, the tree books, no go-ahead row and no risk line', () => {
			const lot = createBriefTreeLot()
			recordTestWriterEnd({ lot })
			modifyA(lot)
			const before = folderOf(lot)

			const answered = snapshotLot({
				lot,
				round: 3,
				extra: ['--beyond-cap', '--by', 'person-a', '--reason', 'one more round'],
			})

			expect({ answered, folder: folderOf(lot) }).toEqual({
				answered: {
					exitCode: 2,
					output: treeBookLines({
						lot,
						snapshotRound: 3,
						files: [{ kind: 'production', file: 'src/a.ts' }],
						writers: { production: ['implementer'] },
					}).join('\n'),
				},
				folder: before,
			})
		})

		it('a linked worktree, src/a.ts modified in it after the end, a snapshot taken from the main checkout → refused, production src/a.ts', () => {
			const lot = createLinkedTreeLot()
			anchorEndInLinked({ lot })
			modifyA(lot)
			const before = folderOf(lot)

			const answered = snapshotLot({ lot, round: 1 })

			expect({ answered, folder: folderOf(lot) }).toEqual({
				answered: {
					exitCode: 2,
					output: treeBookLines({
						lot,
						snapshotRound: 1,
						files: [{ kind: 'production', file: 'src/a.ts' }],
						writers: { production: ['implementer'] },
					}).join('\n'),
				},
				folder: before,
			})
		})

		it.each(taken)('$name', (row) => {
			const lot = createBriefTreeLot()
			row.given(lot)

			const answered = snapshotLot({ lot, round: 1 })

			expect({
				exitCode: answered.exitCode,
				written: folderOf(lot).names.filter((name) => name.startsWith('round-1')),
			}).toEqual({
				exitCode: 0,
				written: ['round-1', 'round-1.base', 'round-1.deleted', 'round-1.state'],
			})
		})
	},
)
