/**
 * `lot snapshot` when the comparison with the last end cannot be made: the round is taken and a `!` line under the taken
 * line says what was not checked and why. A lot whose records do not hold is checked like any other.
 */
import {
	appendFileSync,
	chmodSync,
	existsSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { looseObjectOf } from '../../test/lot-station-workspace.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { stampLastEndTree } from '../../test/station-end-tree.ts'
import {
	createBriefTreeLot,
	overwrite,
	rawEndLines,
	recordTestWriterEnd,
	snapshotLot,
	treeBookLines,
} from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOT_CHECKED =
	'! lot snapshot: not checked: whether test code or production changed after the last end, outside any station: '

function changeA(lot: StationLot, value: number): void {
	overwrite({ lot, file: 'src/a.ts', text: `export const a = ${value}\n` })
}

/** A lot with a brief whose last end, a test writer's, holds a tree of its own. */
function anchoredLot(): StationLot {
	const lot = createBriefTreeLot()
	changeA(lot, 2)
	recordTestWriterEnd({ lot })
	return lot
}

function treeGoneReason(lot: StationLot): string {
	const end = rawEndLines({ lot }).at(-1)
	return `git no longer holds the tree of the end of run ${end?.run} (${end?.at})`
}

/** The names the lot folder holds, sorted. */
function namesOf(lot: StationLot): string[] {
	return readdirSync(lot.lotFolder).sort()
}

type Row = {
	name: string
	given: () => StationLot
	reason: (lot: StationLot) => string
}

const rows: Row[] = [
	{
		name: 'the root object of the end tree is removed',
		given: () => {
			const lot = anchoredLot()
			changeA(lot, 3)
			const tree = String(rawEndLines({ lot }).at(-1)?.stateTree)
			rmSync(looseObjectOf({ root: lot.worktree, revision: tree }))
			return lot
		},
		reason: treeGoneReason,
	},
	{
		name: 'the recorded tree is no object id',
		given: () => {
			const lot = anchoredLot()
			stampLastEndTree({ lot, tree: 'not-a-tree' })
			return lot
		},
		reason: treeGoneReason,
	},
	{
		name: 'a damaged line in events.jsonl',
		given: () => {
			const lot = anchoredLot()
			appendFileSync(lot.eventsFile, 'not an event\n')
			return lot
		},
		reason: () => '1 line(s) of events.jsonl cannot be read, one of them may be the last end',
	},
]

describe(
	'lot snapshot: the comparison with the last end cannot be made',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(rows)('$name, a snapshot -> taken, the `!` line second with its reason', (row) => {
			const lot = row.given()
			const reason = row.reason(lot)

			const answered = snapshotLot({ lot, round: 1 })

			expect({
				exitCode: answered.exitCode,
				second: answered.output.split('\n')[1],
				written: namesOf(lot).filter((name) => name.startsWith('round-1')),
			}).toEqual({
				exitCode: 0,
				second: `${NOT_CHECKED}${reason}`,
				written: ['round-1', 'round-1.base', 'round-1.deleted', 'round-1.state'],
			})
		})

		it('src/a.ts modified and the skills sync manifest no JSON around a token, a snapshot -> exit 1, the fault named, the text never quoted, nothing written', () => {
			const lot = anchoredLot()
			changeA(lot, 3)
			writeFiles({
				root: lot.worktree,
				files: { '.claude/skills/.dialecte-skills.json': '{ "installed": token-s3cr3t }\n' },
			})
			const before = namesOf(lot)

			const answered = snapshotLot({ lot, round: 1 })

			expect({ answered, names: namesOf(lot) }).toEqual({
				answered: { exitCode: 1, output: 'lot snapshot: JSON syntax error' },
				names: before,
			})
		})

		it('brief.json edited by hand and src/a.ts modified after the end, a snapshot -> refused, the tree books, nothing written', () => {
			const lot = createBriefTreeLot()
			recordTestWriterEnd({ lot })
			changeA(lot, 2)
			const brief = join(lot.lotFolder, 'brief.json')
			// a published record is read-only
			chmodSync(brief, 0o644)
			writeFileSync(brief, readFileSync(brief, 'utf8').replace('step 1', 'step one'))
			const before = namesOf(lot)

			const answered = snapshotLot({ lot, round: 1 })

			expect({
				answered,
				names: namesOf(lot),
				taken: existsSync(join(lot.lotFolder, 'round-1')),
			}).toEqual({
				answered: {
					exitCode: 2,
					output: treeBookLines({
						lot,
						snapshotRound: 1,
						files: [{ kind: 'production', file: 'src/a.ts' }],
						writers: { production: ['implementer'] },
					}).join('\n'),
				},
				names: before,
				taken: false,
			})
		})
	},
)
