import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { git, initializeRepository, temporaryFolder } from '../../test/scratch-repository.ts'
import { faultLinesOf, schemaFaultsOf } from '../factory/json-schema/schema-faults.ts'
import { initialOrchestratorState } from '../lib/orchestrator/orchestrator-lanes.ts'
import { orchestratorPaths } from '../lib/orchestrator/orchestrator-paths.ts'
import stateSchema from '../lib/orchestrator/orchestrator-state.schema.json' with { type: 'json' }
import { renderOrchestratorState } from '../lib/orchestrator/render-orchestrator-state.ts'
import { writeOrchestratorState } from '../lib/orchestrator/write-orchestrator-state.ts'
import { processStartTime } from '../lib/process-start-time.ts'
import answerSchema from './orchestrate-lanes.schema.json' with { type: 'json' }
import { runOrchestrate } from './orchestrate.ts'

import { describe, expect, it, onTestFinished } from 'vitest'

import type {
	OrchestratorState,
	OrchestratorStateLane,
} from '../factory/json-schema/generated/orchestrator-state.schema.generated.ts'
import type { JsonSchema } from '../factory/json-schema/json-schema.types.ts'

const BEFORE = '2026-12-01T00:00:00.000Z'
const NOW = new Date('2026-12-26T12:34:56.000Z')
const OLD = { id: 's-old', since: BEFORE }
const NEW = { id: 's-1', since: NOW.toISOString() }
const STATE = initialOrchestratorState({
	workspace: { root: '', key: '' },
	repositories: [],
	now: new Date(BEFORE),
})

function laneOf(params: { name: string; repos?: string[] }): OrchestratorStateLane {
	const { name, repos = [name] } = params
	return { name, repos, holds: [], owns: [], mode: 'running', plan: '', queue: [] }
}

const CLI = laneOf({ name: 'cli' })
const HELD: OrchestratorStateLane = {
	...laneOf({ name: 'E', repos: ['cli'] }),
	holds: ['window'],
	mode: 'hold',
	plan: 'plans/e',
	pin: 'lot-pin',
	sessions: [OLD],
}
const CORE = laneOf({ name: 'core' })
const LANES = [CLI, HELD, CORE]

function folder(...segments: string[]): string {
	const path = join(...segments)
	mkdirSync(path, { recursive: true })
	return path
}

/** `ws` holding the repositories cli, core and docs (no lane holds docs), its state of `lanes` when given. */
function workspaceCase(params: { lanes?: readonly OrchestratorStateLane[]; inRepository?: true }) {
	const root = realpathSync(temporaryFolder('dialecte-orchestrate-takeover-'))
	if (params.inRepository) initializeRepository({ root })
	const workspace = folder(root, 'ws')
	for (const name of ['cli', 'core', 'docs']) initializeRepository({ root: join(workspace, name) })
	const environment = { XDG_STATE_HOME: join(temporaryFolder('dialecte-takeover-state-'), 'home') }
	const home = folder(root, 'home')
	const paths = orchestratorPaths({ workspace, environment, home })
	const state = { ...STATE, workspace: paths.workspace, lanes: params.lanes ?? [] }
	if (params.lanes) writeOrchestratorState({ paths, state })
	return { root, workspace, environment, home, paths, lock: join(paths.folder, 'state.lock') }
}

type Case = ReturnType<typeof workspaceCase>
type Call = { stored: Case; argv: readonly string[]; cwd?: string; lockWaitMs?: number }
function orchestrate({ stored, argv, cwd = stored.workspace, lockWaitMs }: Call) {
	const { environment, home } = stored
	return runOrchestrate({ cwd, argv, environment, home, now: NOW, lockWaitMs })
}

function textIfPresent(path: string): string | undefined {
	return existsSync(path) ? readFileSync(path, 'utf8') : undefined
}

function files(stored: Case) {
	return [stored.paths.state, stored.paths.render].map(textIfPresent)
}

/** The `--json` answer of a call, checked against its schema. */
function answered(call: Call) {
	const result = orchestrate({ ...call, argv: [...call.argv, '--json'] })
	const schema = answerSchema as unknown as JsonSchema
	const schemas = {
		'orchestrate-lanes.schema.json': schema,
		'orchestrator-state.schema.json': stateSchema as unknown as JsonSchema,
	}
	const document = JSON.parse(result.output) as unknown
	const faults =
		result.exitCode === 0
			? faultLinesOf({ faults: schemaFaultsOf({ value: document, schema, schemas }) })
			: []
	return { exitCode: result.exitCode, document, faults }
}

function answerOf(params: { stored: Case; written: boolean; lanes: OrchestratorStateLane[] }) {
	const lanes = params.lanes.map(({ name, repos, sessions }) => ({
		name,
		repos,
		session: sessions?.at(-1) ?? null,
	}))
	const document = { schema: 1, workspace: params.stored.paths.workspace, written: params.written }
	return { exitCode: 0, document: { ...document, lanes }, faults: [] }
}

type Write = {
	argv: readonly string[]
	before?: readonly OrchestratorStateLane[]
	from?: string
	lane: OrchestratorStateLane
	lanes: OrchestratorStateLane[]
}

/** The answer, the state, its render written again even when lost, and no lock left. */
function expectWritten({ argv, before = LANES, from = '.', lane, lanes }: Write): void {
	const written = JSON.stringify(before) !== JSON.stringify(lanes)
	const stored = workspaceCase({ lanes: before })
	const cwd = folder(stored.workspace, from)
	rmSync(stored.paths.render)
	const answer = answered({ stored, argv, cwd })
	const updatedAt = written ? NOW.toISOString() : BEFORE
	const state = { ...STATE, workspace: stored.paths.workspace, lanes, updatedAt }
	expect({
		answer,
		state: JSON.parse(textIfPresent(stored.paths.state) ?? 'null') as unknown,
		render: textIfPresent(stored.paths.render),
		locked: existsSync(stored.lock),
	}).toEqual({
		answer: answerOf({ stored, written, lanes: [lane] }),
		state,
		render: renderOrchestratorState({ state, records: [] }),
		locked: false,
	})
}

const NEW_LANE = laneOf({ name: 'O', repos: ['cli', 'core'] })
const MOVED = { ...HELD, repos: ['core'] }
const SHARED = { ...CORE, repos: ['cli'] }

describe('orchestrate lane', function laneVerb() {
	const CASES: Record<string, Write> = {
		'a new name -> a lane with the defaults, its repositories sorted and unique': {
			argv: ['lane', 'O', '--repo', 'core', '--repo', 'cli', '--repo', 'core'],
			lane: NEW_LANE,
			lanes: [...LANES, NEW_LANE],
		},
		'an existing lane -> its repositories replaced, every other field and its sessions kept': {
			argv: ['lane', 'E', '--repo', 'core'],
			lane: MOVED,
			lanes: [CLI, MOVED, CORE],
		},
		'the same repositories again -> nothing changes, updatedAt stays': {
			argv: ['lane', 'E', '--repo', 'cli', '--repo', 'cli'],
			lane: HELD,
			lanes: LANES,
		},
		'--repo from a subfolder -> its repository, shared with another lane': {
			argv: ['lane', 'core', '--repo', '.'],
			from: 'cli/src',
			lane: SHARED,
			lanes: [CLI, HELD, SHARED],
		},
	}

	it.each(Object.entries(CASES))('%s', function checksLane(_title, write) {
		expectWritten(write)
	})
})

const TAKEN_CORE = { ...CORE, sessions: [NEW] }
const TAKEN_HELD = { ...HELD, sessions: [OLD, NEW] }
const RETURNING = { ...HELD, sessions: [NEW, OLD] }
const RETURNED = { ...HELD, sessions: [NEW, OLD, NEW] }

describe('orchestrate takeover', function takeoverVerb() {
	const CASES: Record<string, Write> = {
		'from a repository one lane holds -> the session appended to that lane': {
			argv: ['takeover', '--session', 's-1'],
			from: 'core/src',
			lane: TAKEN_CORE,
			lanes: [CLI, HELD, TAKEN_CORE],
		},
		'--lane from a shared repository -> appended after the earlier session': {
			argv: ['takeover', '--session', 's-1', '--lane', 'E'],
			from: 'cli',
			lane: TAKEN_HELD,
			lanes: [CLI, TAKEN_HELD, CORE],
		},
		'the session already holding the lane, from a repository no lane holds -> unchanged': {
			argv: ['takeover', '--session', 's-old', '--lane', 'E'],
			from: 'docs',
			lane: HELD,
			lanes: LANES,
		},
		'a session returning after another, at the root of a one-lane state -> appended again': {
			argv: ['takeover', '--session', 's-1'],
			before: [RETURNING],
			lane: RETURNED,
			lanes: [RETURNED],
		},
	}

	it.each(Object.entries(CASES))('%s', function checksTakeover(_title, write) {
		expectWritten(write)
	})

	it('a session the lock holder writes while the takeover waits -> kept, the new one after it', function waits() {
		const stored = workspaceCase({ lanes: [CORE] })
		const held = { ...CORE, sessions: [OLD] }
		holdLock({ stored, release: { ...STATE, workspace: stored.paths.workspace, lanes: [held] } })
		const lane = { ...CORE, sessions: [OLD, NEW] }
		const answer = answered({ stored, argv: TAKE })
		const state = JSON.parse(textIfPresent(stored.paths.state) ?? 'null') as OrchestratorState
		expect({ answer, lanes: state.lanes }).toEqual({
			answer: answerOf({ stored, written: true, lanes: [lane] }),
			lanes: [lane],
		})
	})
})

type Read = { stored: Case; argv?: readonly string[]; cwd?: string; lanes: OrchestratorStateLane[] }

describe('orchestrate current', function currentVerb() {
	const CASES: Record<string, () => Read> = {
		'--lane -> that lane alone': function named() {
			const stored = workspaceCase({ lanes: LANES })
			const cwd = join(stored.workspace, 'docs')
			return { stored, argv: ['--lane', 'E'], cwd, lanes: [HELD] }
		},
		'from a shared repository -> every lane holding it': function shared() {
			const stored = workspaceCase({ lanes: LANES })
			return { stored, cwd: join(stored.workspace, 'cli'), lanes: [CLI, HELD] }
		},
		'from a worktree of a lane, outside the workspace -> that lane': function fromWorktree() {
			const stored = workspaceCase({ lanes: LANES })
			const cwd = join(stored.root, 'linked')
			const of = join(stored.workspace, 'core')
			git({ root: of, args: ['worktree', 'add', '-q', '--detach', cwd] })
			return { stored, cwd, lanes: [CORE] }
		},
		'from the workspace root -> every lane': () => ({
			stored: workspaceCase({ lanes: LANES }),
			lanes: LANES,
		}),
		'in a repository holding the whole workspace -> every lane': function fromAbove() {
			const stored = workspaceCase({ lanes: LANES, inRepository: true })
			const cwd = folder(stored.workspace, 'notes')
			return { stored, argv: ['--workspace', stored.workspace], cwd, lanes: LANES }
		},
		'under a held state lock -> answered, a reader takes no lock': function heldLock() {
			const stored = workspaceCase({ lanes: LANES })
			holdLock({ stored })
			return { stored, lanes: LANES }
		},
	}

	it.each(Object.entries(CASES))('%s', function checksCurrent(_title, layout) {
		const { stored, argv = [], cwd, lanes } = layout()
		rmSync(stored.paths.render)
		const before = files(stored)
		const answer = answered({ stored, argv: ['current', ...argv], cwd, lockWaitMs: 0 })

		expect({ answer, files: files(stored) }).toEqual({
			answer: answerOf({ stored, written: false, lanes }),
			files: before,
		})
	})

	it('text -> one line per candidate', function textAnswer() {
		const stored = workspaceCase({ lanes: LANES })

		expect(orchestrate({ stored, argv: ['current'], cwd: join(stored.workspace, 'cli') })).toEqual({
			exitCode: 0,
			output: `workspace ${stored.workspace}\ncli: no session; repos cli\nE: session s-old since ${BEFORE}; repos cli`,
		})
	})
})

/** Holds until killed; given a state text, writes it 500 ms after the lock appears, then removes the lock. */
const HOLDER = `const fs = require('node:fs')
const [state, lock, text] = process.argv.slice(1)
const poll = setInterval(() => {
	if (text === undefined || !fs.existsSync(lock)) return
	clearInterval(poll)
	setTimeout(() => { fs.writeFileSync(state, text); fs.rmSync(lock) }, 500)
}, 10)`

/** The state lock held by a live process of the test's own: its pid. */
function holdLock({ stored, release }: { stored: Case; release?: OrchestratorState }): number {
	const text = release === undefined ? [] : [JSON.stringify(release)]
	const holder = spawn(process.execPath, ['-e', HOLDER, stored.paths.state, stored.lock, ...text])
	onTestFinished(function stopHolder() {
		holder.kill()
	})
	const pid = holder.pid as number
	writeFileSync(stored.lock, `${pid}\n${processStartTime(pid) ?? ''}\n`)
	return pid
}

type Refusal = Call & { exitCode: number; message: string; locked?: true }

/** A refusal of a call run from one repository of the workspace. */
function from(params: { repository: string; argv: string[]; message: string }): Refusal {
	const stored = workspaceCase({ lanes: LANES })
	const { repository, ...call } = params
	return { ...call, stored, cwd: join(stored.workspace, repository), exitCode: 2 }
}

const NO_LANE =
	'no lane holds docs: name one with --lane <name>, or add it with dialecte orchestrate lane <name> --repo <path>'
const UNKNOWN_LANE = 'unknown lane nope; lanes: cli, E, core'
const NAME_ONE = 'name one lane with --lane <name>'
const TAKE = ['takeover', '--session', 's-1']
const TAKE_HELD = [...TAKE, '--lane', 'E']

function noState(argv: readonly string[]): Refusal {
	const stored = workspaceCase({})
	const message = `no orchestrator state for ${stored.paths.workspace.key}: run dialecte orchestrate init, or name the workspace with --workspace <path>`
	return { stored, argv, exitCode: 1, message }
}

function damaged(argv: readonly string[]): Refusal {
	const stored = workspaceCase({ lanes: LANES })
	writeFileSync(stored.paths.state, '{')
	return { stored, argv, exitCode: 1, message: 'state.json: invalid JSON' }
}

function lockHeld(argv: readonly string[]): Refusal {
	const stored = workspaceCase({ lanes: LANES })
	const pid = holdLock({ stored })
	const message = `the orchestrator state is being written by process ${pid}; run it again`
	return { stored, argv, lockWaitMs: 0, exitCode: 1, message, locked: true }
}

describe('orchestrate lane, takeover and current, refused with nothing written', function refused() {
	const CASES: Record<string, () => Refusal> = {
		'takeover from a shared repository -> one lane to name': () =>
			from({ repository: 'cli', argv: TAKE, message: `${NAME_ONE}: cli, E` }),
		'takeover from the workspace root -> one lane to name among all': () =>
			from({ repository: '.', argv: TAKE, message: `${NAME_ONE}: cli, E, core` }),
		'takeover from a repository no lane holds -> refused': () =>
			from({ repository: 'docs', argv: TAKE, message: NO_LANE }),
		'takeover from a repository outside the workspace -> refused, the one lane not taken':
			function outside() {
				const stored = workspaceCase({ lanes: [CLI] })
				const cwd = initializeRepository({ root: join(stored.root, 'other') })
				const argv = [...TAKE, '--workspace', stored.workspace]
				const message = NO_LANE.replace('docs', '../other')
				return { stored, cwd, argv, exitCode: 2, message }
			},
		'current from a repository no lane holds -> refused': () =>
			from({ repository: 'docs', argv: ['current'], message: NO_LANE }),
		'takeover --lane unknown -> the lanes named': () =>
			from({ repository: '.', argv: [...TAKE, '--lane', 'nope'], message: UNKNOWN_LANE }),
		'current --lane unknown -> the lanes named': () =>
			from({ repository: '.', argv: ['current', '--lane', 'nope'], message: UNKNOWN_LANE }),
		'lane --repo in no checkout -> refused with its value and path': function unknownRepo() {
			const stored = workspaceCase({ lanes: LANES })
			const path = join(stored.workspace, 'gone')
			const message = `--repo gone: ${path} is in no repository checkout inside the workspace ${stored.workspace}`
			return { stored, argv: ['lane', 'E', '--repo', 'gone'], exitCode: 2, message }
		},
		'lane with no state -> init named': () => noState(['lane', 'E', '--repo', 'cli']),
		'takeover with no state -> init named': () => noState(TAKE_HELD),
		'current with no state -> init named': () => noState(['current']),
		'lane on a damaged state -> the loader message': () => damaged(['lane', 'E', '--repo', 'cli']),
		'takeover on a damaged state -> the loader message': () => damaged(TAKE_HELD),
		'current on a damaged state -> the loader message': () => damaged(['current']),
		'lane under a held lock -> its pid named': () => lockHeld(['lane', 'E', '--repo', 'core']),
		'takeover under a held lock -> its pid named': () => lockHeld(TAKE_HELD),
		'takeover with log.jsonl a folder -> the write failure named': function logFolder() {
			const stored = workspaceCase({ lanes: LANES })
			folder(stored.paths.log)
			const message =
				'cannot write the orchestrator state: EISDIR: illegal operation on a directory, read'
			return { stored, argv: TAKE_HELD, exitCode: 1, message }
		},
	}

	it.each(Object.entries(CASES))('%s', function checksRefusal(_title, layout) {
		const { exitCode, message, locked, ...call } = layout()
		const { stored, argv } = call
		const before = files(stored)
		const text = orchestrate(call)
		const json = orchestrate({ ...call, argv: [...argv, '--json'] })

		expect({ text, json, files: files(stored), locked: existsSync(stored.lock) }).toEqual({
			text: { exitCode, output: message },
			json: { exitCode, output: JSON.stringify({ error: message, next: null }) },
			files: before,
			locked: locked ?? false,
		})
	})
})
