/** The usage errors of `orchestrate` with several verbs (P5, V-5): the reason, the usage lines, exit 2, JSON. */
import { runOrchestrate } from './orchestrate.ts'

import { describe, expect, it } from 'vitest'

const STATUS_USAGE = 'dialecte orchestrate status [--workspace <path>] [--json]'
const PERSON_LINES_USAGE = 'dialecte orchestrate person-lines --queue <file> [--json]'
const GATHER_USAGE = 'dialecte orchestrate gather [--repository <path>] [--json]'
const NO_VERB = 'a verb is required: status, person-lines or gather'

/** What `orchestrate <argv>` answers, from a folder with no state home to read. */
function answerOf(argv: string[]) {
	return runOrchestrate({ cwd: '/', argv, environment: {}, home: '/home-none' })
}

describe('orchestrate usage errors', () => {
	it.each([
		{
			title: 'person-lines without --queue',
			argv: ['person-lines'],
			reason: '--queue is required',
			usage: PERSON_LINES_USAGE,
		},
		{
			title: 'person-lines with an extra word',
			argv: ['person-lines', '--queue', 'q.jsonl', 'extra'],
			reason: 'unknown argument extra',
			usage: PERSON_LINES_USAGE,
		},
		{
			title: 'status with --queue',
			argv: ['status', '--queue', 'x'],
			reason: 'unknown option --queue',
			usage: STATUS_USAGE,
		},
		{
			title: 'gather with --workspace',
			argv: ['gather', '--workspace', 'x'],
			reason: 'unknown option --workspace',
			usage: GATHER_USAGE,
		},
		{
			title: 'gather with an extra word',
			argv: ['gather', 'extra'],
			reason: 'unknown argument extra',
			usage: GATHER_USAGE,
		},
	])(
		'V-5 $title -> the reason and the verb usage line, exit 2; --json -> { error, usage, next }',
		({ argv, reason, usage }) => {
			expect({ text: answerOf(argv), json: answerOf([...argv, '--json']) }).toEqual({
				text: { exitCode: 2, output: `${reason}\nUsage: ${usage}` },
				json: { exitCode: 2, output: JSON.stringify({ error: reason, usage, next: null }) },
			})
		},
	)

	it.each([
		{ title: 'no verb', argv: [] as string[], reason: NO_VERB },
		{ title: 'an option alone', argv: ['--bogus'], reason: NO_VERB },
		{ title: 'an unknown verb', argv: ['x'], reason: 'unknown verb x' },
	])(
		'V-5 $title -> the reason and every usage line, exit 2; --json -> usage as an array',
		({ argv, reason }) => {
			expect({ text: answerOf(argv), json: answerOf([...argv, '--json']) }).toEqual({
				text: {
					exitCode: 2,
					output: `${reason}\nUsage: ${STATUS_USAGE}\nUsage: ${PERSON_LINES_USAGE}\nUsage: ${GATHER_USAGE}`,
				},
				json: {
					exitCode: 2,
					output: JSON.stringify({
						error: reason,
						usage: [STATUS_USAGE, PERSON_LINES_USAGE, GATHER_USAGE],
						next: null,
					}),
				},
			})
		},
	)
})
