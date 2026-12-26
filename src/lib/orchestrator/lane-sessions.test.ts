import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import statusSchema from '../../commands/orchestrate-status.schema.json' with { type: 'json' }
import { runOrchestrate } from '../../commands/orchestrate.ts'
import { faultLinesOf, schemaFaultsOf } from '../../factory/json-schema/schema-faults.ts'
import { loadOrchestratorState } from './load-orchestrator-state.ts'
import { OrchestratorFault } from './orchestrator-fault.ts'
import { orchestratorPaths } from './orchestrator-paths.ts'
import stateSchema from './orchestrator-state.schema.json' with { type: 'json' }
import { renderOrchestratorState } from './render-orchestrator-state.ts'

import { describe, expect, it } from 'vitest'

import type {
	OrchestratorState,
	OrchestratorStateLane,
} from '../../factory/json-schema/generated/orchestrator-state.schema.generated.ts'
import type { JsonSchema } from '../../factory/json-schema/json-schema.types.ts'

const FIRST = { id: 's-first', since: '2026-12-26T09:00:00.000Z' }
const LAST = { id: 's-last', since: '2026-12-26T10:00:00.000Z' }

const LANE: OrchestratorStateLane = {
	name: 'cli',
	repos: ['cli'],
	holds: [],
	owns: [],
	mode: 'running',
	plan: 'plans/cli',
	queue: [],
}

const LANE_LINE =
	'- cli: repos=cli; holds=none; owns=none; mode=running; plan=plans/cli; queue=none'

/** The lane with a `sessions` value, whatever its shape. */
function laneWith(params: { sessions: unknown; lane?: OrchestratorStateLane }) {
	return Object.assign({}, params.lane ?? LANE, { sessions: params.sessions })
}

/** The whole `waiting` fixture for `workspace`, its lanes replaced. */
function stateOf(params: {
	workspace: OrchestratorState['workspace']
	lanes: readonly OrchestratorStateLane[]
}): OrchestratorState {
	const fixture = JSON.parse(
		readFileSync(join(import.meta.dirname, 'fixtures', 'waiting.json'), 'utf8'),
	) as OrchestratorState
	return { ...fixture, workspace: params.workspace, lanes: params.lanes }
}

/** The lines of the Lanes section of a render. */
function laneLines(lanes: readonly OrchestratorStateLane[]): string[] {
	const state = stateOf({ workspace: { root: '/w', key: 'w-123456789abc' }, lanes })
	const sections = renderOrchestratorState({ state, records: [] }).split('\n\n')
	const section = sections.find((text) => text.startsWith('## Lanes\n')) ?? ''
	return section.trimEnd().split('\n').slice(1)
}

/** A state holding `lanes` written as `state.json` for a temporary workspace and state home. */
function storedState(lanes: readonly OrchestratorStateLane[]) {
	const root = temporaryFolder('dialecte-lane-sessions-')
	const workspace = join(root, 'workspace')
	mkdirSync(workspace)
	const environment = { XDG_STATE_HOME: join(root, 'state-home') }
	const home = join(root, 'home')
	const paths = orchestratorPaths({ workspace, environment, home })
	const state = stateOf({ workspace: paths.workspace, lanes })
	mkdirSync(paths.folder, { recursive: true })
	writeFileSync(paths.state, `${JSON.stringify(state, null, 2)}\n`)
	return { workspace, environment, home, paths, state }
}

/** The state the loader read, or the code, field and message of its refusal. */
function loaded(lanes: readonly OrchestratorStateLane[]) {
	const stored = storedState(lanes)
	try {
		return { state: loadOrchestratorState({ paths: stored.paths }), written: stored.state }
	} catch (error) {
		if (!(error instanceof OrchestratorFault)) throw error
		return { code: error.code, field: error.field, message: error.message }
	}
}

/** `status --json` of a stored state: the exit code and the parsed document. */
function statusJson(lanes: readonly OrchestratorStateLane[]) {
	const stored = storedState(lanes)
	const result = runOrchestrate({
		cwd: stored.workspace,
		argv: ['status', '--json'],
		environment: stored.environment,
		home: stored.home,
	})
	const document = JSON.parse(result.output) as {
		outcome: string
		state: OrchestratorState | null
		damage: unknown[]
	}
	return { exitCode: result.exitCode, document, written: stored.state }
}

function statusFaults(value: unknown): string[] {
	const status = statusSchema as unknown as JsonSchema
	const schemas = {
		'orchestrate-status.schema.json': status,
		'orchestrator-state.schema.json': stateSchema as unknown as JsonSchema,
	}
	return faultLinesOf({ faults: schemaFaultsOf({ value, schema: status, schemas }) })
}

describe('renderOrchestratorState, the sessions of a lane', function laneSessionsRender() {
	const CASES: Record<string, { lanes: readonly OrchestratorStateLane[]; lines: string[] }> = {
		'a lane with one session -> its line ends with that session id': {
			lanes: [laneWith({ sessions: [LAST] })],
			lines: [`${LANE_LINE}; session=s-last`],
		},
		'a lane with two sessions -> only the last one in the list, without its since': {
			lanes: [laneWith({ sessions: [FIRST, LAST] })],
			lines: [`${LANE_LINE}; session=s-last`],
		},
		'the last entry has the older since -> still the last entry': {
			lanes: [laneWith({ sessions: [LAST, FIRST] })],
			lines: [`${LANE_LINE}; session=s-first`],
		},
		'a lane with a pin and a session -> the session follows the pin': {
			lanes: [laneWith({ sessions: [LAST], lane: { ...LANE, pin: 'lot-pin' } })],
			lines: [`${LANE_LINE}; pin=lot-pin; session=s-last`],
		},
		'a session id with control characters -> escaped on the lane line': {
			lanes: [laneWith({ sessions: [{ ...LAST, id: 's\n## x\u001b' }] })],
			lines: [`${LANE_LINE}; session=s\\u{a}## x\\u{1b}`],
		},
		'a lane without sessions -> its line as before': {
			lanes: [LANE],
			lines: [LANE_LINE],
		},
		'a lane with an empty session list -> its line as before': {
			lanes: [laneWith({ sessions: [] })],
			lines: [LANE_LINE],
		},
	}

	it.each(Object.entries(CASES))('%s', function checksRender(_title, testCase) {
		expect(laneLines(testCase.lanes)).toEqual(testCase.lines)
	})
})

describe('a state whose lanes hold sessions', function laneSessionsRead() {
	const CASES: Record<string, { lanes: readonly OrchestratorStateLane[] }> = {
		'a lane with two sessions of id and since -> the state reads whole, in order': {
			lanes: [laneWith({ sessions: [LAST, FIRST] })],
		},
		'a lane with an empty session list -> the state reads': {
			lanes: [laneWith({ sessions: [] })],
		},
		'one lane with sessions beside one without -> the state reads': {
			lanes: [laneWith({ sessions: [FIRST] }), { ...LANE, name: 'core' }],
		},
	}

	it.each(Object.entries(CASES))('%s', function checksRead(_title, testCase) {
		const result = loaded(testCase.lanes)

		expect(result).toEqual({ state: result.written, written: expect.anything() })
	})

	const STATUS_CASES: Record<string, () => void> = {
		'status --json of a state with sessions -> present, the sessions carried, valid against its schema':
			function statusCarriesSessions() {
				const lanes = [laneWith({ sessions: [FIRST, LAST] }), { ...LANE, name: 'core' }]

				const { exitCode, document, written } = statusJson(lanes)

				expect({
					exitCode,
					outcome: document.outcome,
					state: document.state,
					damage: document.damage,
					faults: statusFaults(document),
				}).toEqual({ exitCode: 0, outcome: 'present', state: written, damage: [], faults: [] })
			},
	}

	it.each(Object.entries(STATUS_CASES))('%s', function runsCase(_title, run) {
		run()
	})
})

describe('a malformed lane session', function laneSessionsRefused() {
	const CASES: Record<string, { sessions: unknown; field: string; message: string }> = {
		'a session without id -> refused at its id': {
			sessions: [{ since: LAST.since }],
			field: 'lanes[0].sessions[0].id',
			message: 'state.json: lanes[0].sessions[0].id: expected string',
		},
		'a session without since -> refused at its since': {
			sessions: [{ id: LAST.id }],
			field: 'lanes[0].sessions[0].since',
			message: 'state.json: lanes[0].sessions[0].since: expected string',
		},
		'a second session without since -> refused at the second entry': {
			sessions: [FIRST, { id: LAST.id }],
			field: 'lanes[0].sessions[1].since',
			message: 'state.json: lanes[0].sessions[1].since: expected string',
		},
		'a session with another field -> the field refused': {
			sessions: [{ ...LAST, role: 'x' }],
			field: 'lanes[0].sessions[0].role',
			message: 'state.json: lanes[0].sessions[0]: unknown field "role"',
		},
		'a session id that is a number -> refused': {
			sessions: [{ ...LAST, id: 42 }],
			field: 'lanes[0].sessions[0].id',
			message: 'state.json: lanes[0].sessions[0].id: expected string',
		},
		'a session since that is a number -> refused': {
			sessions: [{ ...LAST, since: 42 }],
			field: 'lanes[0].sessions[0].since',
			message: 'state.json: lanes[0].sessions[0].since: expected string',
		},
		'a session that is a bare id -> refused': {
			sessions: ['s-last'],
			field: 'lanes[0].sessions[0]',
			message: 'state.json: lanes[0].sessions[0]: expected object',
		},
		'sessions that are one object, not a list -> refused': {
			sessions: LAST,
			field: 'lanes[0].sessions',
			message: 'state.json: lanes[0].sessions: expected array',
		},
	}

	it.each(Object.entries(CASES))('%s', function checksRefusal(_title, testCase) {
		expect(loaded([laneWith({ sessions: testCase.sessions })])).toEqual({
			code: 'state-invalid',
			field: testCase.field,
			message: testCase.message,
		})
	})
})
