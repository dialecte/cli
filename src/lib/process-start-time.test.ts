import {
	processStartTime,
	readStartTime,
	startTimeMemo,
	startTimeOfOutput,
	startTimeReaderOf,
} from './process-start-time.ts'

import { describe, expect, it, onTestFinished } from 'vitest'

import type { StartTimeCommand, StartTimeRun } from './process-start-time.types.ts'

describe('processStartTime', () => {
	it('the same process read under two time zones → the same start time', () => {
		const zone = process.env.TZ
		onTestFinished(function restoreZone() {
			if (zone === undefined) delete process.env.TZ
			else process.env.TZ = zone
		})

		process.env.TZ = 'Asia/Tokyo'
		const inTokyo = processStartTime(process.pid)
		process.env.TZ = 'America/New_York'
		const inNewYork = processStartTime(process.pid)

		expect(inTokyo).toBeDefined()
		expect(inNewYork).toBe(inTokyo)
	})
})

const POWERSHELL_SCRIPT =
	"(Get-Process -Id 42 -ErrorAction Stop).StartTime.ToUniversalTime().ToString('o')"

type ReaderCase = {
	title: string
	platform: NodeJS.Platform
	command: string
	args: string[]
	env: { LC_ALL: string | undefined; TZ: string | undefined }
}

describe('startTimeReaderOf', () => {
	it.each<ReaderCase>([
		{
			title: 'win32 pid 42 -> powershell.exe naming 42',
			platform: 'win32',
			command: 'powershell.exe',
			args: ['-NoProfile', '-NonInteractive', '-Command', POWERSHELL_SCRIPT],
			env: { LC_ALL: undefined, TZ: undefined },
		},
		{
			title: 'darwin pid 42 -> ps lstart in C and UTC',
			platform: 'darwin',
			command: 'ps',
			args: ['-o', 'lstart=', '-p', '42'],
			env: { LC_ALL: 'C', TZ: 'UTC' },
		},
		{
			title: 'linux pid 42 -> ps lstart in C and UTC',
			platform: 'linux',
			command: 'ps',
			args: ['-o', 'lstart=', '-p', '42'],
			env: { LC_ALL: 'C', TZ: 'UTC' },
		},
	])('SR-1 $title', ({ platform, command, args, env }) => {
		const reader: StartTimeCommand = startTimeReaderOf({ platform, pid: 42 })

		expect({
			command: reader.command,
			args: reader.args,
			env: { LC_ALL: reader.options.env?.LC_ALL, TZ: reader.options.env?.TZ },
			encoding: reader.options.encoding,
			windowsHide: reader.options.windowsHide,
			hasTimeout: reader.options.timeout > 0,
		}).toEqual({ command, args, env, encoding: 'utf8', windowsHide: true, hasTimeout: true })
	})
})

describe('startTimeOfOutput', () => {
	it.each([
		{
			title: 'status 0 and ISO text with CRLF -> the trimmed text',
			status: 0,
			stdout: ' 2026-12-22T10:11:12.1234567Z\r\n',
			started: '2026-12-22T10:11:12.1234567Z',
		},
		{
			title: 'status 1 with text -> undefined',
			status: 1,
			stdout: 'Mon Nov 16 10:00:00 2026\n',
			started: undefined,
		},
		{
			title: 'status null and text -> undefined',
			status: null,
			stdout: '2026-12-22T10:11:12Z',
			started: undefined,
		},
		{
			title: 'status 0 and only whitespace -> undefined',
			status: 0,
			stdout: ' \r\n\t',
			started: undefined,
		},
		{ title: 'status 0 and empty text -> undefined', status: 0, stdout: '', started: undefined },
	])('SR-2 $title', ({ status, stdout, started }) => {
		expect(startTimeOfOutput({ status, stdout })).toBe(started)
	})
})

/** A reader that answers from `answers` and counts its asks, a plain function. */
function countingReader(answers: Record<number, string | undefined>) {
	const asked: number[] = []
	return {
		asked,
		read: function readCounting(pid: number): string | undefined {
			asked.push(pid)
			return answers[pid]
		},
	}
}

describe('startTimeMemo', () => {
	it('SM-1 one pid asked twice, then another -> reads 1 then 2', () => {
		const { asked, read } = countingReader({ 1: 'one', 2: 'two' })
		const memo = startTimeMemo({ read })

		const answers = [memo(1), memo(1)]
		const afterFirstPid = asked.length
		answers.push(memo(2))

		expect({ answers, afterFirstPid, reads: asked.length }).toEqual({
			answers: ['one', 'one', 'two'],
			afterFirstPid: 1,
			reads: 2,
		})
	})

	it('SM-2 a pid read as undefined, asked twice -> undefined both, one read', () => {
		const { asked, read } = countingReader({ 7: undefined })
		const memo = startTimeMemo({ read })

		expect({ answers: [memo(7), memo(7)], reads: asked.length }).toEqual({
			answers: [undefined, undefined],
			reads: 1,
		})
	})
})

describe('readStartTime', () => {
	it('SR-3 win32 reader output asked twice -> the same ISO text, not all digits', () => {
		const ran: StartTimeCommand[] = []
		function run(command: StartTimeCommand): StartTimeRun {
			ran.push(command)
			return { status: 0, stdout: ' 2026-12-22T10:11:12.1234567Z\r\n' }
		}

		const first = readStartTime({ pid: 42, platform: 'win32', run })
		const second = readStartTime({ pid: 42, platform: 'win32', run })

		expect(first).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/)
		expect(second).toBe(first)
		expect(ran.map(({ command, args }) => ({ command, script: args.at(-1) }))).toEqual([
			{ command: 'powershell.exe', script: POWERSHELL_SCRIPT },
			{ command: 'powershell.exe', script: POWERSHELL_SCRIPT },
		])
	})
})
