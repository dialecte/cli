/**
 * `lot review`'s tests line names the head the evidence stands on: a gate part taken on the landed tree prints the
 * worktree's HEAD (the landed head), whatever head the part itself names; a part of another tree prints its own head.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { landedLot } from '../../test/lot-review.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { COMMAND_MAP } from '../lib/command-map/command-map.constants.ts'
import { SHORT_SHA_LENGTH } from '../lib/gate-records/gate-records.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runLotReview } from './lot-review.ts'

import { describe, expect, it } from 'vitest'

const PART_HEAD = 'f'.repeat(40)
const OTHER_TREE = '9'.repeat(64)

type HeadCase = {
	name: string
	/** The part's tree: the landed tree, or another. */
	treeOf: (lot: ReturnType<typeof landedLot>) => string
	/** The head the tests line prints: the worktree's HEAD, or the part's own. */
	printedHeadOf: (lot: ReturnType<typeof landedLot>) => string
}

const CASES: HeadCase[] = [
	{
		name: 'a fast part of the landed tree naming another head -> the line prints the landed head',
		treeOf: (lot) => lot.treeHash,
		printedHeadOf: (lot) => lot.head,
	},
	{
		name: 'a fast part of another tree naming a head -> the line prints the head the part names',
		treeOf: () => OTHER_TREE,
		printedHeadOf: () => PART_HEAD,
	},
]

describe('lot review - the head of the gate evidence', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(CASES)('$name', ({ treeOf, printedHeadOf }) => {
		const lot = landedLot()
		const file = join(lot.lotFolder, STORE_FILES.tests)
		const record = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
		writeFileSync(
			file,
			JSON.stringify({
				...record,
				gate: {
					mode: 'fast',
					seq: 0,
					at: '2026-11-17T00:00:00Z',
					head: PART_HEAD,
					stateHash: treeOf(lot),
					failures: [],
				},
			}),
		)
		const { host } = recordingHost({ existing: lot.changeRequest })

		const result = runLotReview({
			cwd: lot.workspace.repository,
			argv: [LOT_NAME, '--no-open'],
			host,
		})

		const shown = printedHeadOf(lot).slice(0, SHORT_SHA_LENGTH)
		expect(result.output.split('\n').find((line) => line.startsWith('tests: '))).toContain(
			`gate fast on ${shown}`,
		)
	})
})

type HelpCase = {
	name: string
	/** The command map's notes of the verb, joined. */
	notes: string
	/** Words the notes say, in any order. */
	words: string[]
}

const HELP_CASES: HelpCase[] = [
	{
		name: 'the gate notes say the fast gate measures a lot from its lot base with a changed-only step',
		notes: (COMMAND_MAP.gate.notes ?? []).join('\n'),
		words: ['tests step only', 'uncommitted work only', 'never stands as the gate'],
	},
	{
		name: 'the lot notes say approve reads the ci-ok job green at the exact head',
		notes: (COMMAND_MAP.lot.notes ?? []).join('\n'),
		words: [
			'hold the ci-ok job green',
			'another green check never stands for it',
			'no gate part is asked for',
		],
	},
]

describe('the command map: the fast gate and the approve gate refusals', () => {
	it.each(HELP_CASES)('$name', ({ notes, words }) => {
		expect(words.filter((word) => !notes.includes(word))).toEqual([])
	})
})
