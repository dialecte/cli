/**
 * `sessionLine` (CB1 section 4.1): the session's one status line in each of its forms. A line names no command the
 * same state refuses (D22): while a station runs it names no `lot session` and no `lot renew`.
 */
import { SESSION_LOT } from '../../../test/lot-session-events.constants.ts'
import { sessionLine } from './lot-session.ts'

import { describe, expect, it } from 'vitest'

import type { LotStatusSession } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { LotTokenTotal } from '../events/token-totals.types.ts'

const NO_TOKENS: LotTokenTotal = {
	value: null,
	exact: false,
	notExact: 0,
	stations: 0,
}
const LOWER_BOUND: LotTokenTotal = {
	value: 1_200_000,
	exact: false,
	notExact: 1,
	stations: 3,
}
const RUNNING = {
	run: 'run-9',
	station: 'implementer',
	at: '2026-11-30T10:30:00.000Z',
}

/** A session for the line tests: recorded, not due, 1 step and 1 round, unless the params say otherwise. */
function sessionWith(params: Partial<LotStatusSession>): LotStatusSession {
	return {
		started: { at: '2026-11-30T10:00:00.000Z', hosts: [] },
		steps: 1,
		rounds: 1,
		stations: 2,
		tokens: NO_TOKENS,
		budget: { steps: 2, rounds: 2 },
		due: null,
		renew: null,
		running: null,
		...params,
	}
}

type Row = {
	name: string
	session: LotStatusSession
	expected: string
	absent?: string[]
}

const FORM_ROWS: Row[] = [
	{
		name: 'recorded, not due: plurals at 1',
		session: sessionWith({}),
		expected: 'session: 1 step, 1 review round (renew at 2 / 2) · tokens n/a',
	},
	{
		name: 'none recorded, not due: plurals at 2 and 0, the start command named',
		session: sessionWith({ started: null, steps: 0, rounds: 2 }),
		expected: `session (none started: dialecte lot session ${SESSION_LOT} start): 0 steps, 2 review rounds (renew at 2 / 2) · tokens n/a`,
	},
	{
		name: 'due by steps, not recorded, nothing running: the renew command',
		session: sessionWith({
			steps: 2,
			rounds: 0,
			due: 'steps',
			tokens: LOWER_BOUND,
		}),
		expected: `session: 2 steps, 0 review rounds: renew due (steps) · tokens ≥ 1.2M · dialecte lot renew ${SESSION_LOT}`,
	},
	{
		name: 'due by rounds, not recorded, nothing running',
		session: sessionWith({ steps: 1, rounds: 2, due: 'rounds' }),
		expected: `session: 1 step, 2 review rounds: renew due (rounds) · tokens n/a · dialecte lot renew ${SESSION_LOT}`,
	},
	{
		name: 'none recorded and due, nothing running: the none-started prefix on the due form',
		session: sessionWith({
			started: null,
			steps: 2,
			rounds: 0,
			due: 'steps',
			tokens: LOWER_BOUND,
		}),
		expected: `session (none started: dialecte lot session ${SESSION_LOT} start): 2 steps, 0 review rounds: renew due (steps) · tokens ≥ 1.2M · dialecte lot renew ${SESSION_LOT}`,
	},
	{
		name: 'none recorded and due by rounds, nothing running: the none-started prefix',
		session: sessionWith({ started: null, steps: 1, rounds: 2, due: 'rounds' }),
		expected: `session (none started: dialecte lot session ${SESSION_LOT} start): 1 step, 2 review rounds: renew due (rounds) · tokens n/a · dialecte lot renew ${SESSION_LOT}`,
	},
	{
		name: 'due, a station running: it names the running station, no renew a refusal would meet',
		session: sessionWith({
			steps: 2,
			rounds: 0,
			due: 'steps',
			tokens: LOWER_BOUND,
			running: RUNNING,
		}),
		expected:
			'session: 2 steps, 0 review rounds: renew due (steps) · tokens ≥ 1.2M · renew after implementer ends (run run-9)',
		absent: ['lot renew'],
	},
	{
		name: 'renew recorded: a fresh session from lot prime',
		session: sessionWith({
			steps: 2,
			due: 'steps',
			renew: {
				at: '2026-11-30T11:00:00.000Z',
				reason: 'budget',
				due: 'steps',
				forced: false,
				partial: false,
			},
		}),
		expected: `session: renew recorded 2026-11-30T11:00:00.000Z (budget): a fresh session from dialecte lot prime ${SESSION_LOT}`,
	},
	{
		name: 'a budget of 3 steps and 1 round: renew at 3 / 1',
		session: sessionWith({
			steps: 0,
			rounds: 0,
			budget: { steps: 3, rounds: 1 },
		}),
		expected: 'session: 0 steps, 0 review rounds (renew at 3 / 1) · tokens n/a',
	},
]

const RUNNING_ROWS: Row[] = [
	{
		name: 'none started, not due, a station running: the bare prefix, no lot session command',
		session: sessionWith({ started: null, running: RUNNING }),
		expected: 'session (none started): 1 step, 1 review round (renew at 2 / 2) · tokens n/a',
		absent: ['lot session', 'lot renew'],
	},
	{
		name: 'none started, due, a station running: the running due form under the bare prefix',
		session: sessionWith({
			started: null,
			steps: 2,
			rounds: 0,
			due: 'steps',
			tokens: LOWER_BOUND,
			running: RUNNING,
		}),
		expected:
			'session (none started): 2 steps, 0 review rounds: renew due (steps) · tokens ≥ 1.2M · renew after implementer ends (run run-9)',
		absent: ['lot session', 'lot renew'],
	},
]

function runRows(params: { rows: Row[] }): void {
	for (const row of params.rows)
		it(row.name, () => {
			expect(sessionLine({ session: row.session, lot: SESSION_LOT })).toBe(row.expected)
			for (const word of row.absent ?? [])
				expect(sessionLine({ session: row.session, lot: SESSION_LOT })).not.toContain(word)
		})
}

describe('sessionLine, the forms', () => {
	runRows({ rows: FORM_ROWS })
})

describe('sessionLine, a station running (D22)', () => {
	runRows({ rows: RUNNING_ROWS })
})
