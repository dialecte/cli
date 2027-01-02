/**
 * A step of a gate's list skipped with no reason counts as not run (FSR-1): real `gate` runs of a lot, and after each
 * the refusal `lot land` and `lot approve` read. Only a default step can be left out, so the fast list is the default
 * one: the package has no `skills:check` script.
 */
import { chmodSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { createStepLot } from '../../test/step-events-lot.ts'
import { testEvidenceRefusalOf } from '../lib/tdd/test-evidence.ts'
import { runGate } from './gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StepLot } from '../../test/step-events-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** With `FAIL_RULES` set, the gate's own `rules` step fails; `moves` also changes a committed file while it does. */
const FAILING_RULES = `if (process.argv[2] === 'rules' && process.env.FAIL_RULES) {
	if (process.env.FAIL_RULES === 'moves') require('node:fs').appendFileSync('src/size.py', '# moved\\n')
	process.exit(1)
}
`

const SUITE = {
	name: 'suite',
	run: 'if [ -n "$FAIL_SUITE" ]; then exit 1; fi',
}
/** With `MOVES` set it passes but changes a committed file: the run ends with no record. */
const MOVES = { name: 'moves', run: 'if [ -n "$MOVES" ]; then echo "# moved" >> src/size.py; fi' }
const SCHEMA = { name: 'schema', run: 'npm run schema:check' }
const SCRIPTS = {
	check: 'true',
	'schema:check': 'true',
	'schema:generate': 'if [ -n "$GENERATE" ]; then echo "value = 2" > src/generated.py; fi',
}

function skippingLot(params: { skip?: Record<string, string> } = {}): StepLot {
	const lot = createStepLot({
		full: [SCHEMA, MOVES, SUITE],
		extraPackage: { scripts: SCRIPTS },
		files: {
			'src/size.py': 'def size():\n    return 3\n',
			'src/generated.py': 'value = 1\n',
		},
	})
	if (params.skip) writeSkip({ lot, skip: params.skip })
	const vitest = join(lot.worktree, 'node_modules', '.bin', 'vitest')
	writeFiles({
		root: lot.worktree,
		files: { 'node_modules/.bin/vitest': "#!/bin/sh\necho ' Tests  1 passed (1)'\n" },
	})
	chmodSync(vitest, 0o755)
	const preload = temporaryFolder('dialecte-failing-rules-')
	writeFiles({ root: preload, files: { 'failing-rules.cjs': FAILING_RULES } })
	vi.stubEnv('NODE_OPTIONS', `--require ${join(preload, 'failing-rules.cjs')}`)
	return lot
}

/** Commits `dialecte.gate.skip` to the package of the lot's worktree. */
function writeSkip(params: { lot: StepLot; skip: Record<string, string> }): void {
	const { worktree } = params.lot
	const packageJson = JSON.parse(readFileSync(join(worktree, 'package.json'), 'utf8')) as {
		dialecte: { gate: Record<string, unknown> }
	}
	packageJson.dialecte.gate.skip = params.skip
	writeFiles({ root: worktree, files: { 'package.json': `${JSON.stringify(packageJson)}\n` } })
	git({ root: worktree, args: ['commit', '-qam', 'chore: skip'] })
}

/** What a case sees after one thing it did: how the run ended, its skills line, and what `lot land` is refused for. */
type Seen = { ended: number | string; skills?: string; refusal: string | undefined }

/** One gate run, the environment in `env` set for it; `replay` lets a record on the tree answer it. */
async function ran(params: {
	lot: StepLot
	mode: 'fast' | 'full'
	env?: Record<string, string>
	replay?: true
}): Promise<Seen> {
	const { lot, mode, env = {} } = params
	for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value)
	const result = await runGate({
		cwd: lot.worktree,
		argv: [`--${mode}`, ...(params.replay ? [] : ['--no-reuse'])],
	})
	for (const name of Object.keys(env)) vi.stubEnv(name, '')
	const output = String(result.output)
	const skills = output.split('\n').find((line) => line.startsWith('skip  skills'))
	return {
		ended: output.includes('reused') ? `${result.exitCode} replayed` : result.exitCode,
		...(skills !== undefined && { skills }),
		refusal: testEvidenceRefusalOf({ lotFolder: lot.lotFolder, worktree: lot.worktree }),
	}
}

function restoreSources(lot: StepLot): void {
	git({ root: lot.worktree, args: ['checkout', '-q', '--', 'src'] })
}

const NOT_WIRED_LINE = 'skip  skills  not wired (no npm script "skills:check")'

function leftOut(folder: string): string {
	return `gate --fast is unfinished on this tree: its skills step has no script and no reason: add the script, or the reason in dialecte.gate.skip, then run dialecte gate --fast in ${folder}`
}

function failed(params: { kind: 'fast' | 'full'; step: string; folder: string }): string {
	const { kind, step, folder } = params
	return `gate --${kind} failed at its ${step} step on this tree: fix it, then run dialecte gate --${kind} --no-reuse in ${folder}`
}

type Scenario = {
	skip?: Record<string, string>
	observed: (lot: StepLot) => Promise<Seen[]>
	expected: (folder: string) => Seen[]
}

const SCENARIOS: [string, Scenario][] = [
	[
		'`runGate`, a listed step skipped with no reason -> unfinished, naming the step and `dialecte.gate.skip`',
		{
			async observed(lot) {
				const fast = await ran({ lot, mode: 'fast' })
				// a replay of the run that left the step out answers nothing either
				const replayed = await ran({ lot, mode: 'fast', replay: true })
				// a full run that ends with no record leaves its start unfinished
				const moved = await ran({ lot, mode: 'full', env: { MOVES: '1' } })
				restoreSources(lot)
				// a run that starts on that tree and whose generators leave it takes nothing from it
				const generated = await ran({ lot, mode: 'full', env: { GENERATE: '1' } })
				restoreSources(lot)
				return [fast, replayed, moved, generated]
			},
			expected(folder) {
				const both = `${leftOut(folder)}; gate --full is unfinished on this tree: run dialecte gate --full in ${folder} to its end`
				return [
					{ ended: 0, skills: NOT_WIRED_LINE, refusal: leftOut(folder) },
					{ ended: '0 replayed', skills: NOT_WIRED_LINE, refusal: leftOut(folder) },
					// its file is changed and not committed: the committed tree is the same
					{ ended: 1, refusal: both },
					{ ended: 0, refusal: both },
				]
			},
		},
	],
	[
		'`runGate`, the same with its reason written -> passing',
		{
			skip: { skills: 'no skills here' },
			async observed(lot) {
				return [await ran({ lot, mode: 'fast' })]
			},
			expected() {
				return [{ ended: 0, skills: 'skip  skills  opted out: no skills here', refusal: undefined }]
			},
		},
	],
	[
		'`runGate`, a fast gate red at `rules`, then a green fast gate that skips a listed step with no reason -> the fast entry turns unfinished, naming that step and no longer `rules`',
		{
			async observed(lot) {
				const red = await ran({ lot, mode: 'fast', env: { FAIL_RULES: '1' } })
				const green = await ran({ lot, mode: 'fast' })
				// a failure with no record of its own: the green run above is not newer than it
				const moved = await ran({ lot, mode: 'fast', env: { FAIL_RULES: 'moves' } })
				restoreSources(lot)
				const replayed = await ran({ lot, mode: 'fast', replay: true })
				// a fast run that left a step out leaves a failed full entry as it is
				const fullRed = await ran({ lot, mode: 'full', env: { FAIL_SUITE: '1' } })
				const after = await ran({ lot, mode: 'fast' })
				return [red, green, moved, replayed, fullRed, after]
			},
			expected(folder) {
				const rulesRed = failed({ kind: 'fast', step: 'rules', folder })
				const suiteRed = failed({ kind: 'full', step: 'suite', folder })
				return [
					{ ended: 1, skills: NOT_WIRED_LINE, refusal: rulesRed },
					{ ended: 0, skills: NOT_WIRED_LINE, refusal: leftOut(folder) },
					{ ended: 1, skills: NOT_WIRED_LINE, refusal: rulesRed },
					{ ended: '0 replayed', skills: NOT_WIRED_LINE, refusal: rulesRed },
					{ ended: 1, refusal: `${rulesRed}; ${suiteRed}` },
					// the fast entry is unfinished again, which a failure on record is said before
					{ ended: 0, skills: NOT_WIRED_LINE, refusal: suiteRed },
				]
			},
		},
	],
]

describe(
	'a gate that skips a step of its list with no reason',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it.each(SCENARIOS)('%s', async (_title, scenario) => {
			const lot = skippingLot({ skip: scenario.skip })

			const observed = await scenario.observed(lot)

			expect(observed).toEqual(scenario.expected(lot.worktree))
		})
	},
)
