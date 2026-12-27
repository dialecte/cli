/**
 * The `local tests:` line of `lot status` and `lot prime` (CF-2): a lot of a CI-first repository is told the tests it
 * runs on the machine, as text and as `tests` in `--json`; a hand-over repository and a lot that is over are told
 * nothing. Read through the real commands over a lot folder and its worktree.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { recordingHost } from '../../test/land-lot.ts'
import { CI_FIRST_WORKFLOW } from '../../test/landed-status-lot.constants.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { changeRequestLot } from '../../test/lot-describe.ts'
import { createStationLot } from '../../test/lot-station-workspace.ts'
import { linkLot } from '../../test/lot-stores.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { playMoves, setIdentityEffort } from '../../test/station-records-workspace.ts'
import { withinStatusLines } from '../../test/status-line-budget.ts'
import { transitionOf } from '../../test/store-records.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ChangeRequestLot } from '../../test/lot-describe.types.ts'
import type { StoreEntry } from '../lib/handover/handover.types.ts'
import type { Transition } from '../lib/store/store.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type HookStep = { name: string; run?: string; counts?: string }

/** The lot a command is asked about: the folder it runs from and the lot's name. */
type AskedLot = { cwd: string; name: string }

const HOOK_STEPS: HookStep[] = [
	{ name: 'check', run: 'npm run check' },
	{ name: 'tests', run: 'npm test', counts: 'tests' },
	{ name: 'rules', run: 'dialecte rules' },
]

/** The package.json of a repository whose hook list is `hook`; none declared when left out. */
function manifestOf(hook?: HookStep[]): string {
	return `${JSON.stringify({
		name: 'repo',
		scripts: { check: 'node check.js', lint: 'node lint.js', test: 'node test.js' },
		...(hook && { dialecte: { gate: { hook } } }),
	})}\n`
}

/** A workflow with the triggers and the one job given. */
function workflowOf(params: { on: string; job: string }): string {
	return ['name: ci', `on: [${params.on}]`, 'jobs:', `  ${params.job}:`, '    name: x', ''].join(
		'\n',
	)
}

/** A lot with a real worktree, linked to its folder as a start links it. */
function linkedLot(
	params: {
		/** The hook list of the base branch; null: a package with none. */
		hook?: HookStep[] | null
		/** `ci.yml` of the base branch; null: none. */
		workflow?: string | null
		/** The hook list the lot's own commit writes. */
		lotHook?: HookStep[]
		later?: Transition[]
		registry?: StoreEntry['state']
	} = {},
): ChangeRequestLot {
	const { hook = HOOK_STEPS, workflow = CI_FIRST_WORKFLOW } = params
	const lot = changeRequestLot({
		mainFiles: {
			'package.json': manifestOf(hook ?? undefined),
			...(workflow !== null && { '.github/workflows/ci.yml': workflow }),
		},
		...(params.lotHook && { lotFiles: { 'package.json': manifestOf(params.lotHook) } }),
		later: params.later,
		registry: params.registry,
	})
	linkLot({ worktree: lot.worktree, lotFolder: lot.lotFolder })
	return lot
}

function askedOf(lot: ChangeRequestLot): AskedLot {
	return { cwd: lot.workspace.repository, name: LOT_NAME }
}

/** A simulated lot (no worktree) of a CI-first repository. */
function simulatedLot(): AskedLot {
	const lot = createStationLot({ simulated: true })
	writeFiles({
		root: lot.workspace.repository,
		files: {
			'package.json': manifestOf(HOOK_STEPS),
			'.github/workflows/ci.yml': CI_FIRST_WORKFLOW,
		},
	})
	return { cwd: lot.cwd, name: lot.name }
}

/** A CI-first lot whose worktree cli writes no step events, its fast gate red after the implementer: a gate is asked. */
function noStepEventsLot(): AskedLot {
	const lot = createStationLot()
	mkdirSync(join(lot.worktree, '.github', 'workflows'), { recursive: true })
	writeFileSync(join(lot.worktree, '.github', 'workflows', 'ci.yml'), CI_FIRST_WORKFLOW)
	writeFileSync(join(lot.worktree, 'package.json'), manifestOf(HOOK_STEPS))
	setIdentityEffort({ lot, level: 'low' })
	playMoves({
		lot,
		noStepEvents: true,
		moves: [
			{ station: 'test-writer', step: 1 },
			{ ledger: 'red' },
			{ station: 'implementer', step: 1 },
			{ ledger: 'green' },
			{ gate: 'fast', passed: false },
		],
	})
	return { cwd: lot.cwd, name: lot.name }
}

/** What `lot status` or `lot prime` answers for the lot, as text and `--json`. */
function answersOf(params: { verb: 'status' | 'prime'; lot: AskedLot }) {
	const { verb, lot } = params
	const { host } = recordingHost()
	const text = runLot({ cwd: lot.cwd, argv: [verb, lot.name], host })
	const json = runLot({ cwd: lot.cwd, argv: [verb, lot.name, '--json'], host })
	const lines = text.output.split('\n')
	const at = lines.findIndex((line) => line.startsWith('local tests: '))
	const read = JSON.parse(json.output) as { state: string; tests?: string }
	return {
		exitCode: text.exitCode,
		lines,
		line: at === -1 ? undefined : lines[at],
		/** The first word of the line printed above it. */
		previous: at === -1 ? undefined : lines[at - 1]?.split(' ')[0],
		state: read.state,
		tests: read.tests,
		hasTests: 'tests' in read,
	}
}

describe('lot status says the local test set', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<{ name: string; arrange: () => AskedLot; line: string; tests: string }>([
		{
			name: '1.1 a hook list with check, a test step and rules → check, rules named, under also:, and `tests` in --json',
			arrange: () => askedOf(linkedLot()),
			line: "local tests: dialecte tdd red, then a whole dialecte tdd green (it first runs check, rules). The whole suite is CI's: run no gate --fast, no gate --full, no contrib and no whole suite here, unless a next line or a refusal names one, and a mutation run only when the lot's mutation switch or its brief asks for one",
			tests:
				"dialecte tdd red, then a whole dialecte tdd green (it first runs check, rules). The whole suite is CI's: run no gate --fast, no gate --full, no contrib and no whole suite here, unless a next line or a refusal names one, and a mutation run only when the lot's mutation switch or its brief asks for one",
		},
		{
			name: '1.2 no hook list → tdd green runs no hook step: rules on the touched files',
			arrange: () => askedOf(linkedLot({ hook: null })),
			line: "local tests: dialecte tdd red, then a whole dialecte tdd green; tdd green runs no hook step here, so run dialecte rules on the touched files; a commit's gate --hook may run the full gate's steps. The whole suite is CI's: run no gate --fast, no gate --full, no contrib and no whole suite here, unless a next line or a refusal names one, and a mutation run only when the lot's mutation switch or its brief asks for one",
			tests:
				"dialecte tdd red, then a whole dialecte tdd green; tdd green runs no hook step here, so run dialecte rules on the touched files; a commit's gate --hook may run the full gate's steps. The whole suite is CI's: run no gate --fast, no gate --full, no contrib and no whole suite here, unless a next line or a refusal names one, and a mutation run only when the lot's mutation switch or its brief asks for one",
		},
		{
			name: '1.3 the lot changed its own hook list → the names of the base branch tip',
			arrange: () =>
				askedOf(
					linkedLot({
						lotHook: [
							{ name: 'lint', run: 'npm run lint' },
							{ name: 'tests', run: 'npm test', counts: 'tests' },
						],
					}),
				),
			line: "local tests: dialecte tdd red, then a whole dialecte tdd green (it first runs check, rules). The whole suite is CI's: run no gate --fast, no gate --full, no contrib and no whole suite here, unless a next line or a refusal names one, and a mutation run only when the lot's mutation switch or its brief asks for one",
			tests:
				"dialecte tdd red, then a whole dialecte tdd green (it first runs check, rules). The whole suite is CI's: run no gate --fast, no gate --full, no contrib and no whole suite here, unless a next line or a refusal names one, and a mutation run only when the lot's mutation switch or its brief asks for one",
		},
		{
			name: '1.8 a gate config the cli refuses → exit 0, tdd green refuses until it is repaired',
			arrange: () => askedOf(linkedLot({ hook: [{ name: 'check' }] })),
			line: "local tests: dialecte tdd red, then a whole dialecte tdd green (it refuses until the gate config is repaired). The whole suite is CI's: run no gate --fast, no gate --full, no contrib and no whole suite here, unless a next line or a refusal names one, and a mutation run only when the lot's mutation switch or its brief asks for one",
			tests:
				"dialecte tdd red, then a whole dialecte tdd green (it refuses until the gate config is repaired). The whole suite is CI's: run no gate --fast, no gate --full, no contrib and no whole suite here, unless a next line or a refusal names one, and a mutation run only when the lot's mutation switch or its brief asks for one",
		},
	])('$name', ({ arrange, line, tests }) => {
		const answers = answersOf({ verb: 'status', lot: arrange() })

		expect({
			exitCode: answers.exitCode,
			line: answers.line,
			previous: answers.previous,
			tests: answers.tests,
		}).toEqual({ exitCode: 0, line, previous: 'also:', tests })
	})

	it.each<{ name: string; arrange: () => AskedLot; state: string }>([
		{
			name: '1.4 no ci.yml → no line, no `tests` key',
			arrange: () => askedOf(linkedLot({ workflow: null })),
			state: 'working',
		},
		{
			name: '1.4 a ci.yml without merge_group → no line, no `tests` key',
			arrange: () =>
				askedOf(linkedLot({ workflow: workflowOf({ on: 'pull_request', job: 'ci-ok' }) })),
			state: 'working',
		},
		{
			name: '1.4 a ci.yml without ci-ok → no line, no `tests` key',
			arrange: () =>
				askedOf(
					linkedLot({ workflow: workflowOf({ on: 'pull_request, merge_group', job: 'lint' }) }),
				),
			state: 'working',
		},
		{
			name: '1.5 a committed lot → no line, no `tests` key',
			arrange: () => askedOf(linkedLot({ registry: 'committed' })),
			state: 'committed',
		},
		{
			name: '1.5 a canceled lot → no line, no `tests` key',
			arrange: () => askedOf(linkedLot({ later: [transitionOf({ seq: 2, state: 'canceled' })] })),
			state: 'canceled',
		},
		{
			name: '1.5 a failed lot → no line, no `tests` key',
			arrange: () => askedOf(linkedLot({ later: [transitionOf({ seq: 2, state: 'failed' })] })),
			state: 'failed',
		},
		{
			name: '1.5 a simulated lot → no line, no `tests` key',
			arrange: simulatedLot,
			state: 'working',
		},
	])('$name', ({ arrange, state }) => {
		const answers = answersOf({ verb: 'status', lot: arrange() })

		expect({ state: answers.state, line: answers.line, hasTests: answers.hasTests }).toEqual({
			state,
			line: undefined,
			hasTests: false,
		})
	})

	it('1.6 a status that fills its line budget → every line kept, plus the local tests line', () => {
		const answers = answersOf({ verb: 'status', lot: askedOf(linkedLot()) })

		expect(answers.lines).toEqual([
			'0001-repo-x working since 2026-11-08T10:00:00.000Z',
			'station test-writer step 1 of 1 · round -/2 · effort medium',
			'session (none started: dialecte lot session 0001-repo-x start): 0 steps, 0 review rounds (renew at 2 / 2) · tokens n/a',
			'step 1 of 3',
			'next: dialecte lot station 0001-repo-x start test-writer --step 1',
			'also: run the stations, then dialecte lot land 0001-repo-x',
			"local tests: dialecte tdd red, then a whole dialecte tdd green (it first runs check, rules). The whole suite is CI's: run no gate --fast, no gate --full, no contrib and no whole suite here, unless a next line or a refusal names one, and a mutation run only when the lot's mutation switch or its brief asks for one",
		])
	})

	it('1.6 the line budget leaves out one local tests line, never two', () => {
		const answers = answersOf({ verb: 'status', lot: askedOf(linkedLot()) })
		const local = answers.lines.filter((line) => line.startsWith('local tests: '))

		expect([
			local.length,
			withinStatusLines(answers.lines),
			withinStatusLines([...answers.lines, ...local]),
		]).toEqual([1, true, false])
	})

	it('1.9 records that ask a fast gate (no step events) → next: names it and the line excepts it', () => {
		const answers = answersOf({ verb: 'status', lot: noStepEventsLot() })

		expect({
			next: answers.lines.find((line) => line.startsWith('next: ')),
			line: answers.line,
		}).toEqual({
			next: 'next: dialecte tdd green && dialecte gate --fast',
			line: "local tests: dialecte tdd red, then a whole dialecte tdd green (it first runs check, rules). The whole suite is CI's: run no gate --fast, no gate --full, no contrib and no whole suite here, unless a next line or a refusal names one, and a mutation run only when the lot's mutation switch or its brief asks for one",
		})
	})
})

describe('lot prime says the local test set', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<{
		name: string
		arrange: () => AskedLot
		line: string | undefined
		previous: string | undefined
		tests: string | undefined
		hasTests: boolean
	}>([
		{
			name: '1.7 a CI-first lot → the line under also:, and `tests` in --json',
			arrange: () => askedOf(linkedLot()),
			line: "local tests: dialecte tdd red, then a whole dialecte tdd green (it first runs check, rules). The whole suite is CI's: run no gate --fast, no gate --full, no contrib and no whole suite here, unless a next line or a refusal names one, and a mutation run only when the lot's mutation switch or its brief asks for one",
			previous: 'also:',
			tests:
				"dialecte tdd red, then a whole dialecte tdd green (it first runs check, rules). The whole suite is CI's: run no gate --fast, no gate --full, no contrib and no whole suite here, unless a next line or a refusal names one, and a mutation run only when the lot's mutation switch or its brief asks for one",
			hasTests: true,
		},
		{
			name: '1.7 a hand-over repository → no line, no `tests` key',
			arrange: () => askedOf(linkedLot({ workflow: null })),
			line: undefined,
			previous: undefined,
			tests: undefined,
			hasTests: false,
		},
	])('$name', ({ arrange, line, previous, tests, hasTests }) => {
		const answers = answersOf({ verb: 'prime', lot: arrange() })

		expect({
			line: answers.line,
			previous: answers.previous,
			tests: answers.tests,
			hasTests: answers.hasTests,
		}).toEqual({ line, previous, tests, hasTests })
	})
})
