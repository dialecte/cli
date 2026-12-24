import { isWriterRunning } from './pid-lock.ts'

import { describe, expect, it } from 'vitest'

import type { LockWriter, PidCheck } from './pid-lock.types.ts'

const PID = 4242
const STARTED = 'Mon Nov 16 10:00:00 2026'
const OTHER = 'Tue Nov 17 11:11:11 2026'

const ALIVE: PidCheck = { isAlive: () => true }
const GONE: PidCheck = { isAlive: () => false }
/** The seam that reads the recorded start of a live pid: the writer it judges runs. */
const RECORDED: PidCheck = { ...ALIVE, startTimeOf: () => STARTED }

type WriterCheckCase = {
	title: string
	writer: LockWriter
	check: PidCheck
	running: boolean
}

/**
 * The writer and the seam `isWriterRunning` judges through, WC-1 to WC-3, each with the answer it must give. Each row
 * also judges the same writer through RECORDED, which must answer running: the answer comes from the seam, not from a
 * writer that is never read.
 */
const WRITER_CHECK_CASES: WriterCheckCase[] = [
	{
		title: 'WC-1 alive, seam reads the recorded start -> true',
		writer: { pid: PID, started: STARTED },
		check: RECORDED,
		running: true,
	},
	{
		title: 'WC-2 alive, seam reads another start (reused pid) -> false',
		writer: { pid: PID, started: STARTED },
		check: { ...ALIVE, startTimeOf: () => OTHER },
		running: false,
	},
	{
		title: 'WC-3 pid not alive through the seam -> false',
		writer: { pid: PID, started: STARTED },
		check: GONE,
		running: false,
	},
]

describe('isWriterRunning through the check seam', () => {
	it.each(WRITER_CHECK_CASES)('$title', ({ writer, check, running }) => {
		const answers = [RECORDED, check].map(function runningThrough(seam) {
			return isWriterRunning({ writer, check: seam })
		})
		expect(answers).toEqual([true, running])
	})
})
