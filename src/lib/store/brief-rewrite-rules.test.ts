/**
 * The rules of `checkBriefFields`: `start` runs every check, as today; `rewrite` runs every check but the scope
 * coverage pair (`lots-outside-scope`, `scope-not-covered`), which belongs to the start.
 */
import { messageOfLength } from '../../../test/brief-headline.ts'
import { briefWith } from '../../../test/brief-workspace.ts'
import { checkBriefFields } from './brief.ts'

import { describe, expect, it } from 'vitest'

import type { LotStatusRefusal } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { BriefFieldsResult, BriefRules } from './brief.types.ts'

type RulesRow = {
	title: string
	rules: BriefRules
	lots: Array<{ paths: string[]; message: string }>
	scope: string[]
	/** The refusals, whole and in order. */
	refused: Array<{ field: string; rule: string; detail: string }>
}

const FIRST = 'feat(dataflow): subscribe a data set'
const SECOND = 'feat(index): export the subscriber'
const DATAFLOW_SCOPE = ['src/dataflow/']
const WIDER_SCOPE = ['src/dataflow/', 'src/index.ts']
const OUTSIDE_LOTS = [{ paths: ['src/dataflow/', 'src/index.ts'], message: FIRST }]
const UNCOVERING_LOTS = [{ paths: ['src/dataflow/'], message: FIRST }]

const OUTSIDE_REFUSAL = {
	field: 'lots[0].paths',
	rule: 'lots-outside-scope',
	detail: 'src/index.ts is inside no scope entry',
}

const RULES_ROWS: RulesRow[] = [
	{
		title: 'start, a lot path outside the scope -> refused lots-outside-scope, as today',
		rules: 'start',
		lots: OUTSIDE_LOTS,
		scope: DATAFLOW_SCOPE,
		refused: [OUTSIDE_REFUSAL],
	},
	{
		title: 'start, a scope entry no lot path covers -> refused scope-not-covered, as today',
		rules: 'start',
		lots: UNCOVERING_LOTS,
		scope: WIDER_SCOPE,
		refused: [
			{
				field: 'scope',
				rule: 'scope-not-covered',
				detail: 'no lot path covers the scope entry src/index.ts',
			},
		],
	},
	{
		title: 'rewrite, a lot path outside the start scope -> no coverage fault, accepted',
		rules: 'rewrite',
		lots: OUTSIDE_LOTS,
		scope: DATAFLOW_SCOPE,
		refused: [],
	},
	{
		title: 'rewrite, a scope entry no lot path covers -> no coverage fault, accepted',
		rules: 'rewrite',
		lots: UNCOVERING_LOTS,
		scope: WIDER_SCOPE,
		refused: [],
	},
	{
		title:
			'rewrite, a lot path outside the start scope and a message over 100 -> only the headline refusal',
		rules: 'rewrite',
		lots: [{ paths: ['src/dataflow/', 'src/index.ts'], message: messageOfLength(101) }],
		scope: DATAFLOW_SCOPE,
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
			'rewrite, a lot path outside the start scope and a path in two entries -> only the overlap refusal',
		rules: 'rewrite',
		lots: [
			{ paths: ['src/dataflow/'], message: FIRST },
			{ paths: ['src/dataflow/subscribe.ts', 'src/index.ts'], message: SECOND },
		],
		scope: DATAFLOW_SCOPE,
		refused: [
			{
				field: 'lots[1].paths',
				rule: 'lots-overlap',
				detail: 'src/dataflow/subscribe.ts is in lots[0] and lots[1]: a path belongs to one commit',
			},
		],
	},
]

/** The refusals and whether the brief was parsed. */
function verdictOf(result: BriefFieldsResult): { refused: LotStatusRefusal[]; accepted: boolean } {
	return { refused: result.refused, accepted: result.brief !== undefined }
}

describe('checkBriefFields: start rules check coverage, rewrite rules skip it and keep every other check', () => {
	it.each(RULES_ROWS)('$title', ({ rules, lots, scope, refused }) => {
		expect(verdictOf(checkBriefFields({ value: briefWith({ lots, scope }), rules }))).toEqual({
			refused,
			accepted: refused.length === 0,
		})
	})
})
