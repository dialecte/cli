/** The reader of a played lot's decisions, on whole event files, a scripted cli and a real remote. */
import { join } from 'node:path'

import { ENVELOPE_FIELDS, EVENT_FIELDS_BY_KIND } from '../../../src/lib/events/events.constants.ts'
import { git, initializeRepository, temporaryFolder, writeFiles } from '../../scratch-repository.ts'
import { WORLD_LAYOUT } from './create-world.constants.ts'
import { NOT_A_DECISION } from './read-decisions.constants.ts'
import { readDecisions } from './read-decisions.ts'

import { describe, expect, it } from 'vitest'

import type { PlayedTurn } from './play-walk.types.ts'
import type { ReadDecisionsParams } from './read-decisions.types.ts'

const LOT = '0001-repository-greet'
const HASH = '859731aa2204abe5c4619f0853a9bbfc798c720b817a0344025911f517313c80'
const OTHER_HASH = '8cdf453fdb98d21c03c0846caf9bfeba3885f4794028a300f238ba6060cbeaba'
const STATE_TREE = 'e5181a73ed17bf85c5386629b460e4ba3b70a529'

/** The fields of every line that are decisions. */
const KEPT_ENVELOPE = { schema: 1, lot: LOT, cli: '0.14.0', simulated: false, hostEvent: null }
const WORKTREE_CLI = { version: '0.14.0', stepEvents: true }

/** What the lines of the lot decided, in their order: what every record below holds. */
const DECIDED = {
	stationStart: {
		...KEPT_ENVELOPE,
		kind: 'station.start',
		by: 'host',
		worktreeCli: WORKTREE_CLI,
		station: 'test-reviewer',
		step: 1,
		ordered: true,
	},
	stepStart: {
		...KEPT_ENVELOPE,
		kind: 'step.start',
		by: 'cli',
		step: 'tdd-red',
		heavy: false,
		throwaway: false,
	},
	stepEnd: {
		...KEPT_ENVELOPE,
		kind: 'step.end',
		by: 'cli',
		step: 'tdd-red',
		heavy: false,
		throwaway: false,
		exit: 0,
		stateHash: HASH,
	},
	forecast: {
		...KEPT_ENVELOPE,
		kind: 'forecast',
		by: 'cli',
		trigger: 'start',
		verdict: 'clean',
		verdicts: { clean: 11, exclusive: 0, conflict: 0, unknown: 0 },
	},
	stationEnd: {
		...KEPT_ENVELOPE,
		kind: 'station.end',
		by: 'host',
		worktreeCli: WORKTREE_CLI,
		station: 'test-reviewer',
		step: 1,
		verdict: 'approve',
		exit: 0,
		stateHash: HASH,
		stateTree: STATE_TREE,
		ledgerEntries: 5,
	},
	// a kind the reader's design names no field of
	scopeChanged: {
		...KEPT_ENVELOPE,
		kind: 'scope.changed',
		by: 'cli',
		op: 'add',
		paths: ['src/greet.ts'],
	},
}

type Line = Record<string, unknown>

/** Who wrote a record: the values of every field that is no decision. */
type Writer = { day: string; pid: number; worktree: string; durationMs: number }

const HAND: Writer = { day: '2026-12-26', pid: 100, worktree: '/a/worktree', durationMs: 1236 }
const RUNNER: Writer = { day: '2026-12-27', pid: 200, worktree: '/b/worktree', durationMs: 9000 }

/** The six lines of a record, as the cli writes them for `writer`. */
function linesOf(writer: Writer): Line[] {
	const { day, pid, worktree, durationMs } = writer
	function stamp(rank: number) {
		const at = `${day}T14:0${rank}:00.000Z`
		return { id: `ev-${pid}-${rank}`, at, pid, run: `ev-${pid}-run` }
	}
	const step = { worktree }
	return [
		{ ...DECIDED.stationStart, ...stamp(1), agent: 'test-reviewer', vendor: 'anthropic' },
		{ ...DECIDED.stepStart, ...stamp(2), ...step },
		{ ...DECIDED.stepEnd, ...stamp(3), ...step, durationMs },
		{ ...DECIDED.forecast, ...stamp(4), durationMs },
		// a hand states no exit
		{ ...DECIDED.stationEnd, ...stamp(5), exit: undefined, ledgerTail: `tail-${pid}` },
		{ ...DECIDED.scopeChanged, id: `ev-${pid}-6`, at: stamp(6).at, pid },
	]
}

/** A record of the hand: the lines as they are. */
function handLines(): Line[] {
	return linesOf(HAND)
}

/** A record of the runner: other values in every field that is no decision, a wait, and an exit 0. */
function runnerLines(): Line[] {
	const [start, stepStart, stepEnd, forecast, end, scopeChanged] = linesOf(RUNNER)
	const session = { session: 'session-1', agent: 'claude-agent-acp', processStarted: 'Sat 14:00' }
	const who = {
		executor: 'command',
		attempt: 2,
		agent: 'runner',
		vendor: 'other',
		model: 'another-model',
		tier: 'strong',
		effort: 'high',
		session: 'session-1',
		skills: [{ name: 'code-tdd', how: 'seen' }],
	}
	const spent = {
		tokens: { input: 10, output: 20, cacheRead: 30, cacheWrite: 40 },
		money: { amount: 1.5, currency: 'USD' },
		duration: 61,
	}
	const wait = {
		...KEPT_ENVELOPE,
		id: 'ev-200-wait',
		at: '2026-12-27T14:01:30.000Z',
		pid: 200,
		kind: 'step.wait',
		by: 'cli',
		step: 'tdd-red',
		waitedMs: 4000,
	}
	return [
		{ ...start, ...who, ...spent, runner: session },
		wait,
		stepStart,
		stepEnd,
		forecast,
		{ ...end, ...who, ...spent, runner: { ...session, verdictFrom: 'station' }, exit: 0 },
		scopeChanged,
	]
}

function turn(overrides: Partial<PlayedTurn>): PlayedTurn {
	return {
		state: 'working',
		kind: 'check',
		station: null,
		step: 1,
		verb: 'tdd red',
		exit: 0,
		...overrides,
	}
}

const CASE = {
	file: 'src/greet.test.ts',
	name: 'a name -> its greeting',
	project: '',
	status: 'green',
	flags: [],
	testFileHash: '78093858a500ed0aa28596fa37c313c012db53ed5a5f7019471538a8b6acee12',
	caseHash: '480cc69beefd67905ea95c3e8f23089cc174202dc70a36690d7ed6ccc9e00ffd',
}
/** `tdd status --json`, every key it always answers. */
const TDD = {
	cases: [CASE],
	duplicates: [],
	unfrozen: [],
	openFiles: [],
	findings: [],
	unlisted: [],
	unaccounted: [],
	files: ['src/greet.test.ts'],
	acceptances: [],
	revisions: [],
	movedUses: [],
}
const TREE_FILES = { 'src/greet.ts': 'export {}\n' }
/** The tree of the scratch repository's README with `TREE_FILES`. */
const TREE = '75c76cdeb1b0ba9d58975e977f3f0de969035658'

/** What a record of one side holds; `lines` null: no events file. */
type Recorded = {
	lines: Line[] | null
	/** Text after the lines in the events file. */
	trailing?: string
	turns: PlayedTurn[]
	tdd: { exitCode: number; stdout: string }
	files: Record<string, string>
	message: string
}

function record(overrides: Partial<Recorded> = {}): Recorded {
	return {
		lines: handLines(),
		turns: [
			turn({ kind: 'station', station: 'test-reviewer', verb: 'lot station start' }),
			turn({ kind: 'running', station: 'test-reviewer', verb: 'lot station end' }),
			turn({}),
		],
		tdd: { exitCode: 0, stdout: JSON.stringify(TDD) },
		files: TREE_FILES,
		message: 'feat: greet a name',
		...overrides,
	}
}

/** A world holding `recorded`: its remote's `main`, its lot folder, and a cli answering from it. */
function worldOf(recorded: Recorded): ReadDecisionsParams {
	const folder = temporaryFolder('dialecte-decisions-')
	const repository = initializeRepository({
		root: join(folder, WORLD_LAYOUT.repository),
		files: recorded.files,
	})
	git({ root: repository, args: ['commit', '--amend', '-q', '-m', recorded.message] })
	const remote = join(folder, WORLD_LAYOUT.remote)
	git({ root: folder, args: ['clone', '-q', '--bare', repository, remote] })
	git({ root: repository, args: ['remote', 'add', 'origin', remote] })
	// only the remote's `main` holds what was merged
	writeFiles({ root: repository, files: { 'src/unmerged.ts': 'export {}\n' } })
	git({ root: repository, args: ['add', '-A'] })
	git({ root: repository, args: ['commit', '-q', '-m', 'chore: not merged'] })
	const lotFolder = join(folder, 'lot-folder')
	const text = recorded.lines?.map((line) => `${JSON.stringify(line)}\n`).join('')
	writeFiles({
		root: lotFolder,
		files: text === undefined ? {} : { 'events.jsonl': text + (recorded.trailing ?? '') },
	})
	const status = JSON.stringify({ lot: LOT, folder: lotFolder, worktree: repository })
	return {
		world: {
			folder,
			repository,
			briefPath: join(folder, 'brief.json'),
			environment: {},
			hostStateFile: join(folder, 'host-state.json'),
		},
		walk: { lot: LOT, turns: recorded.turns },
		async run({ argv }) {
			const command = argv.slice(0, 2).join(' ')
			const answers: Record<string, { exitCode: number; stdout: string }> = {
				'lot status': { exitCode: 0, stdout: status },
				'tdd status': recorded.tdd,
			}
			const answer = answers[command] ?? { exitCode: 2, stdout: '' }
			return { ...answer, stderr: '', timedOut: false }
		},
	}
}

/** The lines of the hand with the fields of the line at `rank` replaced. */
function withLine(params: { rank: number; fields: Line }): Partial<Recorded> {
	const { rank, fields } = params
	return { lines: handLines().map((line, at) => (at === rank ? { ...line, ...fields } : line)) }
}

const DECISIONS = {
	positions: [{ state: 'working', kind: 'check', step: 1, verb: 'tdd red', exit: 0 }],
	events: Object.values(DECIDED),
	tdd: TDD,
	tree: TREE,
}

describe('readDecisions', () => {
	it.each([
		{ who: 'a hand, its station end with no exit', recorded: {} },
		{
			who: 'the runner: other writer, times and costs, a wait, one turn a station, another commit',
			recorded: {
				lines: runnerLines(),
				turns: [turn({ kind: 'station', station: 'test-reviewer', verb: 'runner run' }), turn({})],
				message: 'feat: greet a name again',
			},
		},
	])('a record of $who -> the same decisions', async ({ recorded }) => {
		await expect(readDecisions(worldOf(record(recorded)))).resolves.toEqual(DECISIONS)
	})

	it.each([
		{ differs: 'a verdict', changed: withLine({ rank: 4, fields: { verdict: 'back' } }) },
		{ differs: "a step's exit", changed: withLine({ rank: 2, fields: { exit: 1 } }) },
		{
			differs: "a station's exit, 3 against none",
			changed: withLine({ rank: 4, fields: { exit: 3 } }),
		},
		{
			differs: "a step's outcome",
			changed: withLine({ rank: 2, fields: { outcome: 'interrupted' } }),
		},
		{ differs: "a station's round", changed: withLine({ rank: 4, fields: { round: 2 } }) },
		{ differs: 'a state hash', changed: withLine({ rank: 2, fields: { stateHash: OTHER_HASH } }) },
		{ differs: 'one event more', changed: { lines: [...handLines(), handLines()[3]] } },
		{
			differs: "a case's state",
			changed: {
				tdd: {
					exitCode: 0,
					stdout: JSON.stringify({ ...TDD, cases: [{ ...CASE, status: 'red' }] }),
				},
			},
		},
		{ differs: 'the merged tree', changed: { files: { 'src/greet.ts': 'export default 1\n' } } },
		{ differs: 'a turn between stations', changed: { turns: [turn({ exit: 1 })] } },
	])('$differs differs -> not the same decisions', async ({ changed }) => {
		const read = readDecisions(worldOf(record(changed)))

		await expect(read).resolves.toBeDefined()
		const decisions = await read
		expect(decisions).not.toEqual(DECISIONS)
	})

	it.each([
		{ fault: 'a damaged line', changed: { trailing: '{"schema":1,\n' }, named: /damaged/ },
		{
			fault: 'an unknown kind',
			changed: withLine({ rank: 0, fields: { kind: 'station.pause' } }),
			named: /unknown kind/,
		},
		{
			fault: 'an unknown field',
			changed: withLine({ rank: 0, fields: { mood: 'calm' } }),
			named: /unknown field/,
		},
		{ fault: 'no events file', changed: { lines: null }, named: /events\.jsonl/ },
		{
			fault: "no station's end",
			changed: { lines: handLines().filter((line) => line.kind !== 'station.end') },
			named: /station\.end/,
		},
		{
			fault: 'a tdd status that fails',
			changed: { tdd: { exitCode: 1, stdout: JSON.stringify(TDD) } },
			named: /tdd status/,
		},
		{
			fault: 'a tdd status with no case',
			changed: { tdd: { exitCode: 0, stdout: JSON.stringify({ ...TDD, cases: [] }) } },
			named: /no case/,
		},
	])('$fault -> throws, naming it', async ({ changed, named }) => {
		await expect(readDecisions(worldOf(record(changed)))).rejects.toThrow(named)
	})
})

describe('NOT_A_DECISION', () => {
	it('names, per kind, only fields the registry or the envelope holds for it', () => {
		const unheld = Object.entries(NOT_A_DECISION).flatMap(([kind, names]) =>
			names
				.filter(
					(name) => ![...ENVELOPE_FIELDS, ...(EVENT_FIELDS_BY_KIND[kind] ?? [])].includes(name),
				)
				.map((name) => `${kind} ${name}`),
		)

		expect(Object.keys(NOT_A_DECISION)).toEqual(
			expect.arrayContaining(['station.start', 'station.end', 'step.end', 'forecast']),
		)
		expect(unheld).toEqual([])
	})
})
