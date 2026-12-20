/** The commit headline limit through `lot start` and `lot brief`: refused with the field and the length, nothing written. */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { messageOfLength } from '../../test/brief-headline.ts'
import { briefWith } from '../../test/brief-workspace.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { changeRequestLot } from '../../test/lot-describe.ts'
import {
	createdBy,
	createStartWorkspace,
	withJson,
	withLines,
} from '../../test/lot-start-workspace.ts'
import { START_NOW } from '../../test/lot-start.constants.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readTransitions } from '../lib/store/transitions.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ChangeRequestLot } from '../../test/lot-describe.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const BY = 'person-a'
const REASON = 'the commit headline was too long'
const NOTHING_CREATED = { claims: [], lots: [], worktrees: [], storeList: undefined }

describe('lot start: the commit headline', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('lot start with a 101-character message -> refused naming the field and the length, no lot', () => {
		const start = createStartWorkspace({
			brief: briefWith({ lots: [{ paths: ['src/dataflow/'], message: messageOfLength(101) }] }),
		})

		expect({
			result: withLines(
				runLot({ cwd: start.cwd, argv: ['start', start.workspace.briefPath], now: START_NOW }),
			),
			created: createdBy(start),
		}).toEqual({
			result: {
				exitCode: 2,
				lines: [
					'lots[0].message: shape - lots[0].message is 101 characters, over 100: keep one effect in the headline; the rest goes in the summary or the step behaviours',
				],
			},
			created: NOTHING_CREATED,
		})
	})

	it('lot start --json with a 465-character second message -> { refused, next: null }, no lot', () => {
		const start = createStartWorkspace({
			brief: briefWith({
				scope: ['src/dataflow/', 'src/index.ts'],
				lots: [
					{ paths: ['src/dataflow/'], message: 'feat(dataflow): subscribe a data set' },
					{ paths: ['src/index.ts'], message: messageOfLength(465) },
				],
			}),
		})

		expect({
			result: withJson(
				runLot({
					cwd: start.cwd,
					argv: ['start', start.workspace.briefPath, '--json'],
					now: START_NOW,
				}),
			),
			created: createdBy(start),
		}).toEqual({
			result: {
				exitCode: 2,
				json: {
					refused: [
						{
							field: 'lots[1].message',
							rule: 'shape',
							detail:
								'lots[1].message is 465 characters, over 100: keep one effect in the headline; the rest goes in the summary or the step behaviours',
						},
					],
					next: null,
				},
			},
			created: NOTHING_CREATED,
		})
	})

	it('lot start --dry-run with a 101-character message -> refused, nothing claimed', () => {
		const start = createStartWorkspace({
			brief: briefWith({ lots: [{ paths: ['src/dataflow/'], message: messageOfLength(101) }] }),
		})

		expect({
			result: withLines(
				runLot({
					cwd: start.cwd,
					argv: ['start', start.workspace.briefPath, '--dry-run'],
					now: START_NOW,
				}),
			),
			created: createdBy(start),
		}).toEqual({
			result: {
				exitCode: 2,
				lines: [
					'lots[0].message: shape - lots[0].message is 101 characters, over 100: keep one effect in the headline; the rest goes in the summary or the step behaviours',
				],
			},
			created: NOTHING_CREATED,
		})
	})
})

/** The lot's stored brief text and its parsed value. */
function storedBriefOf(lot: ChangeRequestLot): { text: string; value: Record<string, unknown> } {
	const text = readFileSync(join(lot.lotFolder, 'brief.json'), 'utf8')
	return { text, value: JSON.parse(text) as Record<string, unknown> }
}

/** `lot brief <lot> --from <the stored brief with changes> --by --reason`. */
function rewrite(params: { lot: ChangeRequestLot; changes: Record<string, unknown> }) {
	const text = `${JSON.stringify({ ...storedBriefOf(params.lot).value, ...params.changes }, null, 2)}\n`
	const from = join(temporaryFolder('dialecte-new-brief-'), 'brief.json')
	writeFileSync(from, text)
	return runLot({
		cwd: params.lot.workspace.repository,
		argv: ['brief', LOT_NAME, '--from', from, '--by', BY, '--reason', REASON],
	})
}

const TWO_LOTS = [
	{ paths: ['src/'], message: 'feat(x): x answers one' },
	{ paths: ['changes/'], message: 'docs(x): the fragment' },
]

describe('lot brief: the commit headline', { timeout: STORE_CASE_TIMEOUT }, () => {
	it("lot brief rewriting a working lot's message to 101 characters -> refused, nothing written", () => {
		const lot = changeRequestLot()
		const before = {
			brief: storedBriefOf(lot).text,
			transitions: readTransitions({ lotFolder: lot.lotFolder }).length,
		}

		const result = rewrite({
			lot,
			changes: { lots: [{ paths: ['src/', 'changes/'], message: messageOfLength(101) }] },
		})

		expect({
			result,
			after: {
				brief: storedBriefOf(lot).text,
				transitions: readTransitions({ lotFolder: lot.lotFolder }).length,
			},
		}).toEqual({
			result: {
				exitCode: 1,
				output:
					'lot brief: lots[0].message is 101 characters, over 100: keep one effect in the headline; the rest goes in the summary or the step behaviours: nothing written',
			},
			after: before,
		})
	})

	it('lot brief rewriting the second lot of two to 150 characters -> refused naming lots[1].message, nothing written', () => {
		const lot = changeRequestLot({ brief: { lots: TWO_LOTS } })
		const before = {
			brief: storedBriefOf(lot).text,
			transitions: readTransitions({ lotFolder: lot.lotFolder }).length,
		}

		const result = rewrite({
			lot,
			changes: { lots: [TWO_LOTS[0], { ...TWO_LOTS[1], message: messageOfLength(150) }] },
		})

		expect({
			result,
			after: {
				brief: storedBriefOf(lot).text,
				transitions: readTransitions({ lotFolder: lot.lotFolder }).length,
			},
		}).toEqual({
			result: {
				exitCode: 1,
				output:
					'lot brief: lots[1].message is 150 characters, over 100: keep one effect in the headline; the rest goes in the summary or the step behaviours: nothing written',
			},
			after: before,
		})
	})

	it("lot brief rewriting a working lot's message to exactly 100 characters -> rewritten", () => {
		const lot = changeRequestLot()

		const result = rewrite({
			lot,
			changes: { lots: [{ paths: ['src/', 'changes/'], message: messageOfLength(100) }] },
		})

		expect(result).toEqual({
			exitCode: 0,
			output: `lot brief: ${LOT_NAME} rewritten (lots[0].message) by ${BY}`,
		})
	})
})
