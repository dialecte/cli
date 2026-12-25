import { messageOfLength } from '../../../test/brief-headline.ts'
/** The commit headline limit of `checkBriefFields`: a lot's message of at most 100 characters (literal lengths here). */
import { briefWith } from '../../../test/brief-workspace.ts'
import { changeRequestLot } from '../../../test/lot-describe.ts'
import { prepareChangeRequest } from '../change-request/change-request-sources.ts'
import { checkBriefFields } from './brief.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type HeadlineRow = {
	title: string
	lots: Array<{ paths: string[]; message: string }>
	scope: string[]
	/** The refusals, whole and in order. */
	refused: Array<{ field: string; rule: 'shape'; detail: string }>
}

const FIRST = { paths: ['src/dataflow/'], message: 'feat(dataflow): subscribe a data set' }
const SECOND_PATHS = ['src/index.ts']
const BOTH_SCOPE = ['src/dataflow/', 'src/index.ts']
const ONE_SCOPE = ['src/dataflow/']

const HEADLINE_ROWS: HeadlineRow[] = [
	{
		title: 'lots[0].message of 101 characters -> refused, naming lots[0].message, 101 and 100',
		lots: [{ paths: ['src/dataflow/'], message: messageOfLength(101) }],
		scope: ONE_SCOPE,
		refused: [
			{
				field: 'lots[0].message',
				rule: 'shape',
				detail:
					'lots[0].message is 101 characters, over 100: keep one effect in the headline; the rest goes in the summary or the step behaviours',
			},
		],
	},
	{
		title:
			'lots[1].message of 150 characters, lots[0] short -> one refusal, naming lots[1].message',
		lots: [FIRST, { paths: SECOND_PATHS, message: messageOfLength(150) }],
		scope: BOTH_SCOPE,
		refused: [
			{
				field: 'lots[1].message',
				rule: 'shape',
				detail:
					'lots[1].message is 150 characters, over 100: keep one effect in the headline; the rest goes in the summary or the step behaviours',
			},
		],
	},
	{
		title: 'two messages over 100 -> one refusal each, lots[0] then lots[1]',
		lots: [
			{ paths: ['src/dataflow/'], message: messageOfLength(465) },
			{ paths: SECOND_PATHS, message: messageOfLength(101) },
		],
		scope: BOTH_SCOPE,
		refused: [
			{
				field: 'lots[0].message',
				rule: 'shape',
				detail:
					'lots[0].message is 465 characters, over 100: keep one effect in the headline; the rest goes in the summary or the step behaviours',
			},
			{
				field: 'lots[1].message',
				rule: 'shape',
				detail:
					'lots[1].message is 101 characters, over 100: keep one effect in the headline; the rest goes in the summary or the step behaviours',
			},
		],
	},
	{
		title: 'a message of 101 two-byte characters -> counted in characters, 101',
		lots: [{ paths: ['src/dataflow/'], message: 'é'.repeat(101) }],
		scope: ONE_SCOPE,
		refused: [
			{
				field: 'lots[0].message',
				rule: 'shape',
				detail:
					'lots[0].message is 101 characters, over 100: keep one effect in the headline; the rest goes in the summary or the step behaviours',
			},
		],
	},
	{
		title: 'a long message on two lines -> only the one-line refusal, no headline refusal',
		lots: [{ paths: ['src/dataflow/'], message: `${messageOfLength(150)}\nsecond line` }],
		scope: ONE_SCOPE,
		refused: [
			{
				field: 'lots[0]',
				rule: 'shape',
				detail: 'lots[0] must be an object with a one-line message',
			},
		],
	},
	{
		title: 'a message of exactly 100 characters -> no refusal',
		lots: [{ paths: ['src/dataflow/'], message: messageOfLength(100) }],
		scope: ONE_SCOPE,
		refused: [],
	},
	{
		title: 'a message of 100 two-byte characters -> no refusal',
		lots: [{ paths: ['src/dataflow/'], message: 'é'.repeat(100) }],
		scope: ONE_SCOPE,
		refused: [],
	},
]

describe('checkBriefFields: the commit headline', () => {
	it.each(HEADLINE_ROWS)('$title', ({ lots, scope, refused }) => {
		const result = checkBriefFields({ value: briefWith({ lots, scope }), rules: 'start' })

		expect({ refused: result.refused, accepted: result.brief !== undefined }).toEqual({
			refused,
			accepted: refused.length === 0,
		})
	})

	it('a stored brief whose message is 465 characters -> the change request still renders it as its title', () => {
		const message = `feat(x): ${messageOfLength(456)}`
		const lot = changeRequestLot({
			brief: { lots: [{ paths: ['src/', 'changes/'], message }] },
		})

		const prepared = prepareChangeRequest({
			lotFolder: lot.lotFolder,
			worktree: lot.worktree,
			baseRef: 'main',
		})

		expect({
			refused: 'refusal' in prepared,
			titleLength: 'refusal' in prepared ? 0 : prepared.sources.messages[0]?.length,
			title: 'refusal' in prepared ? '' : prepared.sources.messages[0],
		}).toEqual({ refused: false, titleLength: 465, title: message })
	})
})
