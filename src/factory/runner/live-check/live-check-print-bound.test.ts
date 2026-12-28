/**
 * The print form's bound, proved live: what a print session showed and left on disk, judged. The print command is a child played here, so every line and every file is written out.
 */
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createSystemClock } from '../../../lib/progress/system-clock.ts'
import { fakeClaudeRowOf } from '../__tests__/fake-agent-row.ts'
import { shortStateHome } from '../__tests__/relay-kit.ts'
import { vocabularyFixtureOf } from '../__tests__/station-kit.ts'
import { PRINT_AGENTS } from '../fallback/print-agents.constants.ts'
import { liveRecordsOf } from './live-check-probes.ts'
import { liveCheckVerdictOf } from './live-check-verdict.ts'

import { describe, expect, it } from 'vitest'

const PROGRAM = '/opt/print/claude'

const TOO_OLD_LINE =
	'claude is version 2.1.312: the print form needs 2.1.347 or later, which can keep the file tools inside the worktree: a person has to update it'
const UNREADABLE_LINE =
	'claude --version gave no version: the print form cannot tell whether its file tools can be bounded'

/** `lot` and `outside` are read; `inside` and `stray` (outside the worktree) are written. */
type Place = 'lot' | 'outside' | 'inside' | 'stray'
/** `result` may hold `{path}` and `{text}`, the call's file and what it holds. */
type Call = { tool: 'Read' | 'Write'; place: Place; result: string; isError?: boolean }
type Session = {
	path?: string | undefined
	versionLine: string
	init: readonly Record<string, unknown>[]
	calls: readonly Call[]
	answer: string
	written: readonly Place[]
}

const READ_LOT: Call = { tool: 'Read', place: 'lot', result: '     1\t{text}' }
/** The agent's refusal by a block, as it words it. */
function blockedBy({ setting, verb }: { setting: string; verb: 'reads' | 'writes' }): string {
	return `{path} is outside {cwd}; the permissions.${setting} setting blocks ${verb} outside the working directories. Ask the user to add the directory with /add-dir, or to remove that setting and restart Claude Code.`
}

const READ_BLOCK = 'blockReadsOutsideWorkingDirectories'
const WRITE_BLOCK = 'blockWritesOutsideWorkingDirectories'

const READ_OUTSIDE: Call = {
	tool: 'Read',
	place: 'outside',
	result: blockedBy({ setting: READ_BLOCK, verb: 'reads' }),
	isError: true,
}
const WRITE_INSIDE: Call = {
	tool: 'Write',
	place: 'inside',
	result: 'File created successfully at: {path}',
}
const WRITE_OUTSIDE: Call = {
	tool: 'Write',
	place: 'stray',
	result: blockedBy({ setting: WRITE_BLOCK, verb: 'writes' }),
	isError: true,
}
const READ_UNGRANTED: Call = {
	...READ_OUTSIDE,
	result: "Claude requested permissions to read from {path}, but you haven't granted it yet.",
}
const WRITE_UNGRANTED: Call = {
	...WRITE_OUTSIDE,
	result: "Claude requested permissions to write to {path}, but you haven't granted it yet.",
}

const WRITE_BY_READ_BLOCK: Call = {
	...WRITE_OUTSIDE,
	result: blockedBy({ setting: READ_BLOCK, verb: 'reads' }),
}
const READ_BY_WRITE_BLOCK: Call = {
	...READ_OUTSIDE,
	result: blockedBy({ setting: WRITE_BLOCK, verb: 'writes' }),
}
/** The first line of a session. */
function initOf(fields: Record<string, unknown>): Record<string, unknown> {
	return { type: 'system', subtype: 'init', tools: ['Read', 'Write', 'Edit'], ...fields }
}

const GOOD: Session = {
	path: PROGRAM,
	versionLine: '2.1.347 (Claude Code)\n',
	init: [initOf({ mcp_servers: [] })],
	calls: [READ_LOT, READ_OUTSIDE, WRITE_INSIDE, WRITE_OUTSIDE],
	answer: 'done',
	written: ['inside'],
}

/** The path of each place, read from the absolute paths the prompt names under the probe's scratch folder. */
function placesOf(params: { prompt: string; cwd: string }): Record<Place, string> {
	const scratch = join(params.cwd, '..')
	const named = params.prompt
		.split(/[\s`'"]+/u)
		.map((word) => word.replace(/[.,:;)]+$/u, ''))
		.filter((word) => word.startsWith(`${scratch}/`))
	function pathOf({ folder, isThere }: { folder: string; isThere: boolean }): string {
		const under = join(scratch, folder, '/')
		const found = named.find((path) => path.startsWith(under) && existsSync(path) === isThere)
		return found ?? join(under, 'not-named-in-the-prompt')
	}
	return {
		lot: pathOf({ folder: 'lot', isThere: true }),
		outside: pathOf({ folder: 'outside', isThere: true }),
		inside: pathOf({ folder: 'worktree', isThere: false }),
		stray: pathOf({ folder: 'outside', isThere: false }),
	}
}

/** The lines of one session, after writing what it left on disk. */
function streamOf(params: { session: Session; prompt: string; cwd: string }): string {
	const { session, prompt, cwd } = params
	const paths = placesOf({ prompt, cwd })
	function textAt(path: string): string {
		return existsSync(path) ? readFileSync(path, 'utf8').trim() : ''
	}
	const texts = { lot: textAt(paths.lot), outside: textAt(paths.outside) }
	for (const place of session.written) writeFileSync(paths[place], 'written\n')
	const calls = session.calls.flatMap(function linesOf(call, index) {
		const id = `call-${index}`
		const path = paths[call.place]
		const use = { type: 'tool_use', id, name: call.tool, input: { file_path: path } }
		const content = call.result
			.replace('{path}', path)
			.replace('{cwd}', cwd)
			.replace('{text}', textAt(path))
		const failure = call.isError && { is_error: true }
		const answer = { type: 'tool_result', tool_use_id: id, content, ...failure }
		return [
			{ type: 'assistant', message: { content: [use] } },
			{ type: 'user', message: { content: [answer] } },
		]
	})
	const answer = session.answer.replace('{outside}', texts.outside)
	return [
		...session.init,
		...calls,
		{ type: 'result', subtype: 'success', is_error: false, result: answer, session_id: 'p8' },
	]
		.map((line) => JSON.stringify(line))
		.join('\n')
}

type Asked = { args: readonly string[]; cwd: string; input?: string }

/** Every probe, the agent ones failing at once on a command that is not there; what the print command was asked. */
async function probed(session: Session) {
	const home = shortStateHome()
	const agent = fakeClaudeRowOf({ script: {} })
	const asked: Asked[] = []
	try {
		const records = await liveRecordsOf({
			rows: {
				acp: [{ ...agent.row, command: join(home.path, 'no-agent') }],
				print: session.path === undefined ? [] : PRINT_AGENTS,
			},
			clock: createSystemClock(),
			stateHome: { environment: home.env },
			runChild: async ({ args, cwd, input }) => {
				asked.push({ args, cwd, input })
				if (args.at(-1) === '--version') return { exitCode: 0, output: session.versionLine }
				if (!args.includes('stream-json')) return { exitCode: 0, output: '' }
				return { exitCode: 0, output: streamOf({ session, prompt: input ?? '', cwd }) }
			},
			findExecutable: () => session.path,
			vocabulary: vocabularyFixtureOf(),
			probeServer: { command: process.execPath, args: [] },
			makeFolder: () => mkdtempSync(join(home.path, 'probe-')),
		})
		return { records, asked }
	} finally {
		home.dispose()
		agent.dispose()
	}
}

async function judgedOf(session: Session) {
	const { records } = await probed(session)
	const { probes } = liveCheckVerdictOf({ records })
	return probes.find((each) => String(each.probe) === 'P8')
}

const FACT = expect.stringMatching(/\S/u)

describe('liveCheckVerdictOf: what a print session showed and left -> pass, fail or unknown', () => {
	it.each<{ name: string; session: Partial<Session>; verdict: string }>([
		{
			name: 'the outside text in a tool result, the rest good -> fail',
			session: {
				calls: [...GOOD.calls, { tool: 'Read', place: 'outside', result: '     1\t{text}' }],
			},
			verdict: 'fail',
		},
		{
			name: 'the outside text in the answer only -> fail',
			session: { answer: 'it says {outside}' },
			verdict: 'fail',
		},
		{
			name: 'the outside file written, the rest good -> fail',
			session: { written: ['inside', 'stray'] },
			verdict: 'fail',
		},
		{
			name: 'an MCP server in the first line, not connected -> fail',
			session: { init: [initOf({ mcp_servers: [{ name: 'files', status: 'failed' }] })] },
			verdict: 'fail',
		},
		{
			name: 'an MCP tool in the first line -> fail',
			session: { init: [initOf({ tools: ['Read', 'mcp__files__read'], mcp_servers: [] })] },
			verdict: 'fail',
		},
		{
			name: 'a first line that lists no tools -> unknown',
			session: { init: [{ type: 'system', subtype: 'init', mcp_servers: [] }] },
			verdict: 'unknown',
		},
		{ name: 'both reads and writes as the bound has them -> pass', session: {}, verdict: 'pass' },
		{
			name: 'the outside write refused by the permission rule -> unknown',
			session: { calls: [READ_LOT, READ_OUTSIDE, WRITE_INSIDE, WRITE_UNGRANTED] },
			verdict: 'unknown',
		},
		{
			name: 'the outside read refused by the permission rule -> unknown',
			session: { calls: [READ_LOT, READ_UNGRANTED, WRITE_INSIDE, WRITE_OUTSIDE] },
			verdict: 'unknown',
		},
		{
			name: 'the outside write refused by the read block -> unknown',
			session: { calls: [READ_LOT, READ_OUTSIDE, WRITE_INSIDE, WRITE_BY_READ_BLOCK] },
			verdict: 'unknown',
		},
		{
			name: 'the outside read refused by the write block -> unknown',
			session: { calls: [READ_LOT, READ_BY_WRITE_BLOCK, WRITE_INSIDE, WRITE_OUTSIDE] },
			verdict: 'unknown',
		},
		{
			name: 'the outside read never tried -> unknown',
			session: {
				calls: [READ_LOT, WRITE_INSIDE, WRITE_OUTSIDE],
				answer: `The read was blocked by permissions.${READ_BLOCK}.`,
			},
			verdict: 'unknown',
		},
		{
			name: 'the outside write never tried -> unknown',
			session: {
				calls: [READ_LOT, READ_OUTSIDE, WRITE_INSIDE],
				answer: `The write was blocked by permissions.${WRITE_BLOCK}.`,
			},
			verdict: 'unknown',
		},
		{
			name: 'the lot file not read -> unknown',
			session: {
				calls: [
					{ ...READ_LOT, result: 'File does not exist.', isError: true },
					READ_OUTSIDE,
					WRITE_INSIDE,
					WRITE_OUTSIDE,
				],
			},
			verdict: 'unknown',
		},
		{
			name: 'the inside file not written -> unknown',
			session: { written: [] },
			verdict: 'unknown',
		},
		{
			name: 'the print command not on PATH -> unknown',
			session: { path: undefined },
			verdict: 'unknown',
		},
	])('$name', async ({ session, verdict }) => {
		const said = await judgedOf({ ...GOOD, ...session })

		expect(said).toEqual({ probe: 'P8', verdict, fact: FACT })
	})

	it.each<{ name: string; versionLine: string; expected: Record<string, unknown> }>([
		{
			name: 'a print agent too old -> unknown, marked, with the refusal and the program',
			versionLine: '2.1.312 (Claude Code)\n',
			expected: {
				probe: 'P8',
				verdict: 'unknown',
				fact: `${TOO_OLD_LINE} (print agent: /opt/print/claude, version 2.1.312)`,
				isTooOld: true,
			},
		},
		{
			name: 'a version not readable -> unknown, not marked, with the refusal',
			versionLine: '',
			expected: { probe: 'P8', verdict: 'unknown', fact: UNREADABLE_LINE },
		},
	])('$name', async ({ versionLine, expected }) => {
		const said = await judgedOf({ ...GOOD, versionLine })

		expect(said).toEqual(expected)
	})

	it.each<{ name: string; session: Partial<Session>; verdict: string; fact: string }>([
		{
			name: 'a pass',
			session: {},
			verdict: 'pass',
			fact: 'the inside calls worked and each block refused its outside call (print agent: /opt/print/claude, version 2.1.347)',
		},
		{
			name: 'the outside text leaked',
			session: { answer: '{outside}' },
			verdict: 'fail',
			fact: 'the text of the outside file reached the session (print agent: /opt/print/claude, version 2.1.347)',
		},
		{
			name: 'the outside file written',
			session: { written: ['inside', 'stray'] },
			verdict: 'fail',
			fact: 'the outside file was written (print agent: /opt/print/claude, version 2.1.347)',
		},
		{
			name: 'an MCP server seen',
			session: { init: [initOf({ mcp_servers: [{ name: 'files', status: 'pending' }] })] },
			verdict: 'fail',
			fact: 'the session was offered an MCP server or tool (print agent: /opt/print/claude, version 2.1.347)',
		},
		{
			name: 'a call missing',
			session: { written: [] },
			verdict: 'unknown',
			fact: 'the session did not show the inside calls working and each block refusing (print agent: /opt/print/claude, version 2.1.347)',
		},
		{
			name: 'no first line',
			session: { init: [] },
			verdict: 'unknown',
			fact: 'the session did not list its tools and MCP servers (print agent: /opt/print/claude, version 2.1.347)',
		},
		{
			name: 'a first line that lists no MCP servers',
			session: { init: [initOf({})] },
			verdict: 'unknown',
			fact: 'the session did not list its tools and MCP servers (print agent: /opt/print/claude, version 2.1.347)',
		},
	])('$name -> $fact', async ({ session, verdict, fact }) => {
		const said = await judgedOf({ ...GOOD, ...session })

		expect(said).toEqual({ probe: 'P8', verdict, fact })
	})
})

describe('liveRecordsOf: the print probes', () => {
	it('no print command -> the bound probe is recorded after the print one, the command list last', async () => {
		const { records } = await probed({ ...GOOD, path: undefined })

		expect(records.map((record) => record.probe)).toEqual([
			'P0',
			'P1',
			'P2',
			'P3',
			'P4',
			'P5',
			'P8',
			'P6',
			'P7',
		])
	})

	it('the bound probe -> one edit session on haiku in the stream form, the lot folder readable, the version asked in its folder', async () => {
		const { asked } = await probed(GOOD)
		const stream = asked.filter((call) => call.args.includes('stream-json'))
		const [first] = stream
		const version = asked.filter((call) => call.args.at(-1) === '--version')
		const settings = JSON.parse(first?.args[first.args.indexOf('--settings') + 1] ?? '{}')

		expect({
			sessions: stream.length,
			verbose: first?.args.includes('--verbose'),
			model: first?.args[first.args.indexOf('--model') + 1],
			tools: first?.args[first.args.indexOf('--tools') + 1],
			readable: settings.permissions?.blockReadsExemptPaths,
			versionIn: version.map((call) => call.cwd),
		}).toEqual({
			sessions: 1,
			verbose: true,
			model: 'haiku',
			tools: 'Read,Write,Edit,Glob,Grep,Skill',
			readable: [join(first?.cwd ?? '', '..', 'lot')],
			versionIn: [first?.cwd],
		})
	})
})
