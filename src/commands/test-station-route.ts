/**
 * How the tests of a lot are revised in the state it is in: the one answer `tdd red` and `lot revised` name a route
 * from. Reads files and git only, never a host.
 */
import { existsSync } from 'node:fs'

import { readLanding } from '../lib/handover/land-record.ts'
import { lotState } from '../lib/store/lot-state.ts'
import { runningStart } from '../lib/store/next-station.ts'
import { mergedTipOf } from '../lib/store/reopen-lot.ts'
import { openEditStart } from '../lib/store/running-edit-refusal.ts'
import { readStationRecords } from '../lib/store/station-records.ts'
import { ledgerPath } from '../lib/tdd/tdd-files.ts'
import { REVISING_STATION } from '../lib/tdd/tdd.constants.ts'
import { STATION_START_REFUSED_STATES } from './lot-station.constants.ts'

import type { LotStateInput } from '../lib/store/store.types.ts'
import type { AnsweredTestStationRoute, TestStationRoute } from './test-station-route.types.ts'

/**
 * The route of the lot, read as if every open question were answered (a question hides both a running station and a
 * ready lot); a lot a station can still start on is then told to answer first.
 */
export function testStationRouteOf(params: {
	lotFolder: string
	input: LotStateInput
}): TestStationRoute {
	const { lotFolder, input } = params
	const questions = lotState(input).openQuestions
	const answered = answeredRouteOf({ lotFolder, input: answeredOf({ input, questions }) })
	if (questions.length === 0 || answered.kind === 'fresh' || answered.kind === 'closed')
		return answered
	return { kind: 'answer', questions, answered }
}

/** The lot's records with an answer to each of `questions`: only for reading the state behind them. */
function answeredOf(params: {
	input: LotStateInput
	questions: readonly { id: string }[]
}): LotStateInput {
	const { input, questions } = params
	const answers = questions.map(({ id }) => ({ question: id, answer: '', by: '', at: '' }))
	return { ...input, answers: [...input.answers, ...answers] }
}

function answeredRouteOf(params: {
	lotFolder: string
	input: LotStateInput
}): AnsweredTestStationRoute {
	const { lotFolder, input } = params
	const { state } = lotState(input)
	if (STATION_START_REFUSED_STATES.includes(state)) return { kind: 'closed', state }
	if (state !== 'ready') {
		const running = runningStart(readStationRecords({ lotFolder, input }).timeline)
		if (running === null) return { kind: 'start' }
		if (running.station === REVISING_STATION) return { kind: 'running', start: running.at }
		return { kind: 'start', station: running.station }
	}
	if (readLanding({ lotFolder }) === undefined) {
		const { worktree } = input.identity
		return { kind: 'fresh', carries: worktree !== null && existsSync(ledgerPath(worktree)) }
	}
	// a merge git cannot tell reads as not merged: the start's own refusal then names the repair
	const merge = mergedTipOf({ lotFolder })
	if ('tip' in merge && merge.tip !== undefined) return { kind: 'closed', state: 'merged' }
	const open = openEditStart({ lotFolder, input })
	return { kind: 'reopen', ...(open !== undefined && { station: open.station }) }
}
