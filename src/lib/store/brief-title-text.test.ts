/** A commit entry's title is public text: checked at the start as the summary and the steps are. */
import { VALID_BRIEF } from '../../../test/brief-workspace.constants.ts'
import { briefWith, checkArgumentsOf, createBriefWorkspace } from '../../../test/brief-workspace.ts'
import { FIRST_WORD } from '../../../test/forbidden-words-workspace.constants.ts'
import { configureMachine } from '../../../test/forbidden-words-workspace.ts'
import { planEntryOf, writeMarkedPlan } from '../../../test/plan-block.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { checkBrief } from './brief.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { BriefWorkspace } from '../../../test/brief-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Row = {
	label: string
	messages: string[]
	arrange: (workspace: BriefWorkspace) => void
	field: string
	holds: string
}

const ROWS: Row[] = [
	{
		label: 'a commit title holding a link -> refused',
		messages: ['feat: see https://example.com/notes'],
		arrange: () => {},
		field: 'lots[0].message',
		holds: 'path or a link',
	},
	{
		label: 'a second commit title holding a path -> refused, that title named',
		messages: ['feat: subscribe', 'fix: the reader in src/lib/store'],
		arrange: () => {},
		field: 'lots[1].message',
		holds: 'path or a link',
	},
	{
		label: 'a commit title holding a forbidden word -> refused',
		messages: [`feat: the ${FIRST_WORD} reader`],
		arrange: () => configureMachine({ userFileLines: [FIRST_WORD] }),
		field: 'lots[0].message',
		holds: 'forbidden word',
	},
	{
		label: 'a commit title holding a plan entry id -> refused',
		messages: ['feat: CI2a subscribes'],
		arrange: (workspace) => {
			writeMarkedPlan({
				briefFolder: workspace.briefFolder,
				file: 'lot-plan.md',
				lots: [
					planEntryOf({ id: 'CONFIG', branch: String(VALID_BRIEF.branch) }),
					planEntryOf({ id: 'CI2a', branch: 'feat/other' }),
				],
			})
		},
		field: 'lots[0].message',
		holds: 'plan entry id',
	},
]

describe('brief commit titles - their public text', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$label', ({ messages, arrange, field, holds }) => {
		const workspace = createBriefWorkspace()
		arrange(workspace)
		const lots = messages.map((message, index) => ({
			paths: [`src/dataflow/part-${index}.ts`],
			message,
		}))

		expect(checkBrief(checkArgumentsOf({ workspace, brief: briefWith({ lots }) })).refused).toEqual(
			[{ field, rule: 'public-text', detail: `${field} holds a ${holds}` }],
		)
	})
})
