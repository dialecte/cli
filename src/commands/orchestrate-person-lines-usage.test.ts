/** The usage errors of `orchestrate` with several verbs (P5, V-5): the reason, the usage lines, exit 2, JSON. */
import { runOrchestrate } from './orchestrate.ts'

import { describe, expect, it } from 'vitest'

const STATUS_USAGE = 'dialecte orchestrate status [--workspace <path>] [--json]'
const PERSON_LINES_USAGE = 'dialecte orchestrate person-lines --queue <file> [--json]'
const GATHER_USAGE = 'dialecte orchestrate gather [--repository <path>] [--json]'
const TURN_INPUT_USAGE =
	'dialecte orchestrate turn-input --role <word> --rules <file> --arrived <file> [--notes <file>]... [--queue <file>] [--repository <path>]'
const INIT_USAGE = 'dialecte orchestrate init [--workspace <path>] [--repo <path>]... [--json]'
const LANE_USAGE = 'dialecte orchestrate lane <name> --repo <path>... [--workspace <path>] [--json]'
const TAKEOVER_USAGE =
	'dialecte orchestrate takeover --session <id> [--lane <name>] [--workspace <path>] [--json]'
const CURRENT_USAGE = 'dialecte orchestrate current [--lane <name>] [--workspace <path>] [--json]'
const NO_VERB =
	'a verb is required: status, person-lines, gather, turn-input, init, lane, takeover or current'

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
		{
			title: 'init with an extra word',
			argv: ['init', 'extra'],
			reason: 'unknown argument extra',
			usage: INIT_USAGE,
		},
		{
			title: 'init with --queue',
			argv: ['init', '--queue', 'x'],
			reason: 'unknown option --queue',
			usage: INIT_USAGE,
		},
		{
			title: 'init with an empty --repo',
			argv: ['init', '--repo', ''],
			reason: '--repo needs a value',
			usage: INIT_USAGE,
		},
		{
			title: 'init with an empty --workspace',
			argv: ['init', '--workspace', ''],
			reason: '--workspace needs a value',
			usage: INIT_USAGE,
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
		{
			title: 'turn-input with an extra word',
			argv: ['turn-input', 'extra'],
			reason: 'unknown argument extra',
		},
		{
			title: 'turn-input with an empty --role',
			argv: ['turn-input', '--role', ''],
			reason: '--role needs a value',
		},
	])('V-5 $title -> the reason and its usage line, exit 2', ({ argv, reason }) => {
		expect(answerOf(argv)).toEqual({
			exitCode: 2,
			output: `${reason}\nUsage: ${TURN_INPUT_USAGE}`,
		})
	})

	it.each([
		{
			title: 'lane without a name',
			argv: ['lane', '--repo', 'x'],
			reason: 'a lane name is required',
			usage: LANE_USAGE,
		},
		{
			title: 'lane with an empty name',
			argv: ['lane', '', '--repo', 'x'],
			reason: 'a lane name is required',
			usage: LANE_USAGE,
		},
		{
			title: 'lane with two names',
			argv: ['lane', 'a', 'b', '--repo', 'x'],
			reason: 'unknown argument b',
			usage: LANE_USAGE,
		},
		{
			title: 'lane without --repo',
			argv: ['lane', 'a'],
			reason: '--repo is required',
			usage: LANE_USAGE,
		},
		{
			title: 'lane with an empty --repo',
			argv: ['lane', 'a', '--repo', ''],
			reason: '--repo needs a value',
			usage: LANE_USAGE,
		},
		{
			title: 'lane with an empty --workspace',
			argv: ['lane', 'a', '--repo', 'x', '--workspace', ''],
			reason: '--workspace needs a value',
			usage: LANE_USAGE,
		},
		{
			title: 'takeover without --session',
			argv: ['takeover'],
			reason: '--session is required',
			usage: TAKEOVER_USAGE,
		},
		{
			title: 'takeover with an empty --session',
			argv: ['takeover', '--session', ''],
			reason: '--session needs a value',
			usage: TAKEOVER_USAGE,
		},
		{
			title: 'takeover with an empty --lane',
			argv: ['takeover', '--session', 's', '--lane', ''],
			reason: '--lane needs a value',
			usage: TAKEOVER_USAGE,
		},
		{
			title: 'takeover with an empty --workspace',
			argv: ['takeover', '--session', 's', '--workspace', ''],
			reason: '--workspace needs a value',
			usage: TAKEOVER_USAGE,
		},
		{
			title: 'takeover with an extra word',
			argv: ['takeover', 'a', '--session', 's'],
			reason: 'unknown argument a',
			usage: TAKEOVER_USAGE,
		},
		{
			title: 'current with an empty --lane',
			argv: ['current', '--lane', ''],
			reason: '--lane needs a value',
			usage: CURRENT_USAGE,
		},
		{
			title: 'current with an empty --workspace',
			argv: ['current', '--workspace', ''],
			reason: '--workspace needs a value',
			usage: CURRENT_USAGE,
		},
		{
			title: 'current with --session',
			argv: ['current', '--session', 's'],
			reason: 'unknown option --session',
			usage: CURRENT_USAGE,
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
		{
			title: 'turn-input, which takes no --json, with it',
			argv: ['turn-input', '--json'],
			reason: 'unknown option --json',
			usage: TURN_INPUT_USAGE,
		},
		{
			title: 'takeover --session followed by --json',
			argv: ['takeover', '--lane', 'cli', '--session', '--json'],
			reason: '--session needs a value',
			usage: TAKEOVER_USAGE,
		},
		{
			title: 'current --lane followed by --workspace',
			argv: ['current', '--json', '--lane', '--workspace'],
			reason: '--lane needs a value',
			usage: CURRENT_USAGE,
		},
		{
			title: 'lane --repo followed by --json',
			argv: ['lane', 'a', '--repo', '--json'],
			reason: '--repo needs a value',
			usage: LANE_USAGE,
		},
		{
			title: 'status --workspace followed by --json',
			argv: ['status', '--workspace', '--json'],
			reason: '--workspace needs a value',
			usage: STATUS_USAGE,
		},
	])('$title -> no value taken: the usage error in JSON, exit 2', ({ argv, reason, usage }) => {
		expect(answerOf(argv)).toEqual({
			exitCode: 2,
			output: JSON.stringify({ error: reason, usage, next: null }),
		})
	})

	it.each([{ title: 'gather --repository followed by --json', folder: '/--json' }])(
		'$title -> the word is the folder, as before: the plain refusal, exit 2',
		({ folder }) => {
			expect(answerOf(['gather', '--repository', '--json'])).toEqual({
				exitCode: 2,
				output: `${folder} is not a directory`,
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
					output: `${reason}\nUsage: ${STATUS_USAGE}\nUsage: ${PERSON_LINES_USAGE}\nUsage: ${GATHER_USAGE}\nUsage: ${TURN_INPUT_USAGE}\nUsage: ${INIT_USAGE}\nUsage: ${LANE_USAGE}\nUsage: ${TAKEOVER_USAGE}\nUsage: ${CURRENT_USAGE}`,
				},
				json: {
					exitCode: 2,
					output: JSON.stringify({
						error: reason,
						usage: [
							STATUS_USAGE,
							PERSON_LINES_USAGE,
							GATHER_USAGE,
							TURN_INPUT_USAGE,
							INIT_USAGE,
							LANE_USAGE,
							TAKEOVER_USAGE,
							CURRENT_USAGE,
						],
						next: null,
					}),
				},
			})
		},
	)
})
