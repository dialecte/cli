import { isWriterConfirmed, writerStateOf } from './pid-lock.ts'

import { describe, expect, it } from 'vitest'

import type { LockWriter, PidCheck, WriterState } from './pid-lock.types.ts'

const PID = 4242
const STARTED = 'Mon Nov 16 10:00:00 2026'
const OTHER = 'Tue Nov 17 11:11:11 2026'

const ALIVE: PidCheck = { isAlive: () => true }
const GONE: PidCheck = { isAlive: () => false }

type StateCase = {
	id: string
	title: string
	writer: LockWriter
	check: PidCheck
	state: WriterState
}

/** The inputs of the reading, WS-1 to WS-7, each with the state it must answer. */
const STATE_CASES: StateCase[] = [
	{
		id: 'WS-1',
		title: 'WS-1 no pid -> gone',
		writer: { pid: undefined, started: STARTED },
		check: ALIVE,
		state: 'gone',
	},
	{
		id: 'WS-2',
		title: 'WS-2 pid not alive -> gone',
		writer: { pid: PID, started: STARTED },
		check: GONE,
		state: 'gone',
	},
	{
		id: 'WS-3',
		title: 'WS-3 alive, same start -> running',
		writer: { pid: PID, started: STARTED },
		check: { ...ALIVE, startTimeOf: () => STARTED },
		state: 'running',
	},
	{
		id: 'WS-4',
		title: 'WS-4 alive, other start -> gone',
		writer: { pid: PID, started: STARTED },
		check: { ...ALIVE, startTimeOf: () => OTHER },
		state: 'gone',
	},
	{
		id: 'WS-5',
		title: 'WS-5 alive, no start recorded -> unconfirmed',
		writer: { pid: PID, started: undefined },
		check: { ...ALIVE, startTimeOf: () => STARTED },
		state: 'unconfirmed',
	},
	{
		id: 'WS-6',
		title: 'WS-6 alive, start unread -> unconfirmed',
		writer: { pid: PID, started: STARTED },
		check: { ...ALIVE, startTimeOf: () => undefined },
		state: 'unconfirmed',
	},
	{
		id: 'WS-10',
		title: 'WS-10 dead pid, digits-only start -> gone',
		writer: { pid: PID, started: '1766398272000' },
		check: GONE,
		state: 'gone',
	},
	{
		id: 'WS-7',
		title: 'WS-7 alive, digits-only start -> unconfirmed',
		writer: { pid: PID, started: '1766398272000' },
		check: { ...ALIVE, startTimeOf: () => OTHER },
		state: 'unconfirmed',
	},
]

describe('writerStateOf', () => {
	it.each(STATE_CASES)('$title', ({ writer, check, state }) => {
		expect(writerStateOf({ writer, check })).toBe(state)
	})

	it('WS-8 alive, start unreadable, no ps -> unconfirmed, not confirmed', () => {
		const writer = { pid: PID, started: STARTED }
		const check: PidCheck = {
			...ALIVE,
			startTimeOf: () => undefined,
			startTimesReadable: () => false,
		}

		expect({
			state: writerStateOf({ writer, check }),
			confirmed: isWriterConfirmed({ writer, check }),
		}).toEqual({ state: 'unconfirmed', confirmed: false })
	})

	it('WS-9 alive, ISO start recorded and read the same -> running', () => {
		const iso = '2026-12-22T10:11:12.1234567Z'
		const check: PidCheck = { ...ALIVE, startTimeOf: () => iso }

		expect(writerStateOf({ writer: { pid: PID, started: iso }, check })).toBe('running')
	})
})

describe('isWriterConfirmed', () => {
	it('IC-1 the inputs of WS-1..WS-7 -> true for WS-3 only', () => {
		const confirmed = STATE_CASES.map(({ id, writer, check }) => ({
			id,
			confirmed: isWriterConfirmed({ writer, check }),
		}))

		expect(confirmed).toEqual([
			{ id: 'WS-1', confirmed: false },
			{ id: 'WS-2', confirmed: false },
			{ id: 'WS-3', confirmed: true },
			{ id: 'WS-4', confirmed: false },
			{ id: 'WS-5', confirmed: false },
			{ id: 'WS-6', confirmed: false },
			{ id: 'WS-10', confirmed: false },
			{ id: 'WS-7', confirmed: false },
		])
	})
})
