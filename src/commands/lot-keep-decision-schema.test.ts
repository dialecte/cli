/**
 * `lot keep` and `lot unkeep --json` against `lot-keep-decision.schema.json`, version 1: the decision document for a
 * lot kept, kept already, released and damaged, and the error branch of an unknown id; every document with no fault.
 */
import { createBriefWorkspace } from '../../test/brief-workspace.ts'
import { UNKEEP_REASON } from '../../test/keep-decision-workspace.constants.ts'
import {
	damageLot,
	jsonOrText,
	keepVerb,
	keptJsonOf,
	signedBy,
	writeKeepLine,
} from '../../test/keep-decision-workspace.ts'
import { addLotWithoutWorktree, addLotWorktree } from '../../test/lot-keep-workspace.ts'
import { lotKeepDecisionFaultsOf } from '../../test/lot-status-schema.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { describe, expect, it } from 'vitest'

import type { BriefWorkspace } from '../../test/brief-workspace.types.ts'

const NAME = '0001-repo-kept'

type DecisionRow = {
	title: string
	verb: 'keep' | 'unkeep'
	/** The id the verb is given. */
	id: string
	reason: string | undefined
	arrange: (workspace: BriefWorkspace) => void
	exitCode: number
	json: unknown
}

const DECISION_ROWS: DecisionRow[] = [
	{
		title: 'keep, a committed lot not kept',
		verb: 'keep',
		id: NAME,
		reason: undefined,
		arrange: (workspace) => {
			addLotWithoutWorktree({ workspace, name: NAME, state: 'committed' })
		},
		exitCode: 0,
		json: { schema: 1, lot: NAME, kept: keptJsonOf(), written: true, next: null },
	},
	{
		title: 'keep, the reason kept already',
		verb: 'keep',
		id: NAME,
		reason: undefined,
		arrange: (workspace) => {
			const lotFolder = addLotWithoutWorktree({ workspace, name: NAME, state: 'committed' })
			writeKeepLine({ lotFolder })
		},
		exitCode: 0,
		json: { schema: 1, lot: NAME, kept: keptJsonOf(), written: false, next: null },
	},
	{
		title: 'unkeep, a kept committed lot with its worktree',
		verb: 'unkeep',
		id: NAME,
		reason: UNKEEP_REASON,
		arrange: (workspace) => {
			const lot = addLotWorktree({ workspace, name: NAME, state: 'committed' })
			writeKeepLine({ lotFolder: lot.lotFolder })
		},
		exitCode: 0,
		json: {
			schema: 1,
			lot: NAME,
			kept: null,
			written: true,
			next: `dialecte lot prune ${NAME}`,
		},
	},
	{
		title: 'keep, a damaged lot',
		verb: 'keep',
		id: NAME,
		reason: undefined,
		arrange: (workspace) => {
			const lotFolder = addLotWithoutWorktree({ workspace, name: NAME, state: 'committed' })
			damageLot({ lotFolder })
		},
		exitCode: 0,
		json: { schema: 1, lot: NAME, kept: keptJsonOf(), written: true, next: null },
	},
	{
		title: 'keep, an unknown id',
		verb: 'keep',
		id: 'absent',
		reason: undefined,
		arrange: () => {},
		exitCode: 2,
		json: { schema: 1, error: expect.stringContaining('absent'), next: null },
	},
]

describe('lot keep and lot unkeep --json', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(DECISION_ROWS)(
		'$title -> exit and the document with version 1, no fault',
		({ verb, id, reason, arrange, exitCode, json }) => {
			const workspace = createBriefWorkspace()
			arrange(workspace)

			const result = keepVerb({
				cwd: workspace.repository,
				verb,
				words: [id, ...signedBy({ reason }), '--json'],
			})
			const printed = jsonOrText(result.output)

			expect({
				exitCode: result.exitCode,
				json: printed,
				faults: lotKeepDecisionFaultsOf(printed),
			}).toEqual({ exitCode, json, faults: [] })
		},
	)
})
