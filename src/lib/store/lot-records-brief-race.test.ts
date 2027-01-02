/** `readCheckedLotState` against a brief write that lands between its read of the transitions and of the brief. */
import { chmodSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createBriefWorkspace, writeStoreLot } from '../../../test/brief-workspace.ts'
import { recordBrief, transitionOf } from '../../../test/store-records.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readCheckedLotState, registryOfLotFolder } from './lot-records.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Transition } from './store.types.ts'

/** What runs once, after the reader's first read of the transitions; and how many reads it made. */
const reader = vi.hoisted(() => ({ between: undefined as undefined | (() => void), reads: 0 }))

vi.mock('./transitions.ts', async function interleavedTransitions(importOriginal) {
	const actual = await importOriginal<typeof import('./transitions.ts')>()
	return {
		...actual,
		readTransitions: function readThenInterleave(params: { lotFolder: string }) {
			const transitions = actual.readTransitions(params)
			reader.reads += 1
			const between = reader.between
			reader.between = undefined
			between?.()
			return transitions
		},
	}
})

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
	reader.between = undefined
})

/** The brief of the lot with another summary. */
function changedBriefOf(folder: string): string {
	const brief = JSON.parse(readFileSync(join(folder, 'brief.json'), 'utf8')) as object
	return `${JSON.stringify({ ...brief, summary: 'A second text.' }, null, 2)}\n`
}

type Row = {
	label: string
	later: Transition[]
	before: (folder: string) => void
	between: undefined | ((folder: string) => void)
	damage: string | undefined
	transitions: number | undefined
	reads: number
}

const ROWS: Row[] = [
	{
		label: 'a brief written between its two reads -> read once more, the lot not damaged',
		later: [],
		before: () => {},
		between: (folder) => recordBrief({ lotFolder: folder, text: changedBriefOf(folder) }),
		damage: undefined,
		transitions: 2,
		reads: 2,
	},
	{
		label: 'a brief edited outside its writer -> read once more only, the lot damaged',
		later: [],
		before: (folder) => {
			const path = join(folder, 'brief.json')
			const text = changedBriefOf(folder)
			// the stored brief is read-only
			chmodSync(path, 0o644)
			writeFileSync(path, text)
		},
		between: undefined,
		damage: 'brief.json is not the brief its start or its last lot brief recorded',
		transitions: undefined,
		reads: 2,
	},
	{
		label: 'a damage that is not the brief -> read once',
		later: [transitionOf({ seq: 2, at: 'yesterday' })],
		before: () => {},
		between: undefined,
		damage: 'a transition holds a time the store does not write',
		transitions: undefined,
		reads: 1,
	},
]

describe('readCheckedLotState', () => {
	it.each(ROWS)('$label', { timeout: STORE_CASE_TIMEOUT }, (row) => {
		const folder = writeStoreLot({
			workspace: createBriefWorkspace(),
			name: '0001-repo-branch',
			scope: ['src/'],
			later: row.later,
		})
		row.before(folder)
		reader.reads = 0
		reader.between = row.between && (() => row.between?.(folder))

		const checked = readCheckedLotState({
			lotFolder: folder,
			registry: registryOfLotFolder(folder),
		})

		expect({
			damage: checked && 'damage' in checked ? checked.damage : undefined,
			transitions: checked && 'input' in checked ? checked.input.transitions.length : undefined,
			reads: reader.reads,
		}).toEqual({ damage: row.damage, transitions: row.transitions, reads: row.reads })
	})
})
