/**
 * A gate run of a lot that failed or was stopped stays on record (FSR-1): real `gate` runs of a lot, and after each the
 * refusal `lot land` and `lot approve` read. A killed run is the cli spawned by the case itself, killed once its step
 * (or its record) holds.
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { createStepLot, eventsOfStep } from '../../test/step-events-lot.ts'
import { killQuietly } from '../factory/runner/__tests__/fake-agent-row.ts'
import { testEvidenceRefusalOf } from '../lib/tdd/test-evidence.ts'
import { runGate } from './gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StepLot } from '../../test/step-events-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const CLI_SOURCE = join(import.meta.dirname, '..', 'cli.ts')

/** A pytest-style step failing while `FAIL` names it. */
function failingWhenNamed(name: string): string {
	return `case " $FAIL " in *" ${name} "*) echo "1 failed, 1 passed in 0.01s"; exit 1;; esac; echo "2 passed in 0.01s"`
}

/** A shell that holds while the variable names a marker file, its sleeper's pid written there. */
function holdsWhen(variable: string): string {
	return `if [ -n "$${variable}" ]; then sleep 60 >/dev/null 2>&1 & echo $! > "$${variable}"; wait; fi`
}

const TESTS = { name: 'tests', run: failingWhenNamed('tests'), counts: 'tests' as const }
const RULES = { name: 'rules', run: failingWhenNamed('rules') }
const SLOW = { name: 'slow', run: holdsWhen('SLOW') }
const MOVES = {
	name: 'moves',
	run: 'if [ -n "$MOVES" ]; then echo "# moved" >> src/size.py; exit 1; fi',
}
/** A shell that, while `BLOCKED` names the tests record, puts a folder in its place: no write of it succeeds. */
const BLOCKS = 'if [ -n "$BLOCKED" ]; then mv "$BLOCKED" "$BLOCKED.kept" && mkdir "$BLOCKED"; fi'
/**
 * With `GENERATE` set it rewrites a committed file; with `GENHOLD` it holds the run before the list's first step; with
 * `BLOCKED` the tests record cannot be written once it is done.
 */
const SCHEMA_SCRIPTS = {
	'schema:check': 'true',
	'schema:generate': `if [ -n "$GENERATE" ]; then echo "value = 2" > src/generated.py; fi; ${holdsWhen('GENHOLD')}; ${BLOCKS}`,
}
const SCHEMA = { name: 'schema', run: 'npm run schema:check' }

/** A package of the lot's repository with its own full list, its one step named after it. */
function packageJsonOf(name: string): string {
	const step = { name: `suite-${name}`, run: failingWhenNamed(`suite-${name}`) }
	return `${JSON.stringify({ name, dialecte: { gate: { full: [step] } } })}\n`
}

/** With `HELD` set it leaves `held.bin`, whose clean filter then holds the run between its steps and its record. */
const SUITE = {
	name: 'suite',
	run: `if [ -n "$HELD" ]; then echo held > held.bin; fi; ${failingWhenNamed('suite')}`,
}

function gateLot(): StepLot {
	const lot = createStepLot({
		fast: [TESTS, RULES],
		full: [SCHEMA, SLOW, MOVES, TESTS, SUITE],
		release: [TESTS, SUITE],
		extraPackage: { scripts: SCHEMA_SCRIPTS },
		files: {
			'src/size.py': 'def size():\n    return 3\n',
			'src/generated.py': 'value = 1\n',
			'.gitattributes': 'held.bin filter=held\n',
			'packages/a/package.json': packageJsonOf('a'),
			'packages/b/package.json': packageJsonOf('b'),
		},
	})
	git({
		root: lot.worktree,
		args: ['config', 'filter.held.clean', `${holdsWhen('HELD')}; cat`],
	})
	return lot
}

/** What a case sees after one thing it did: how the run ended, and what `lot land` would now be refused for. */
type Seen = { ended: number | string; refusal: string | undefined }

function seen(params: { lot: StepLot; ended: number | string }): Seen {
	const { lotFolder, worktree } = params.lot
	return { ended: params.ended, refusal: testEvidenceRefusalOf({ lotFolder, worktree }) }
}

/** One gate run in this process, `fail` naming its red step; `replay` lets a record on the tree answer it. */
async function ran(params: {
	lot: StepLot
	mode: 'fast' | 'full' | 'release'
	fail?: string
	moves?: true
	generates?: true
	replay?: true
	/** The generators leave the tests record unwritable; it is put back after the run. */
	blocks?: true
	/** The package the run is in, from the worktree; the top when absent. */
	folder?: string
}): Promise<Seen> {
	const { lot, mode } = params
	vi.stubEnv('FAIL', params.fail ?? '')
	vi.stubEnv('MOVES', params.moves ? '1' : '')
	vi.stubEnv('GENERATE', params.generates ? '1' : '')
	const record = join(lot.lotFolder, 'tests.json')
	vi.stubEnv('BLOCKED', params.blocks ? record : '')
	const result = await runGate({
		cwd: join(lot.worktree, params.folder ?? ''),
		argv: [`--${mode}`, ...(params.replay ? [] : ['--no-reuse'])],
	})
	vi.stubEnv('FAIL', '')
	vi.stubEnv('MOVES', '')
	vi.stubEnv('GENERATE', '')
	vi.stubEnv('BLOCKED', '')
	if (existsSync(`${record}.kept`) && statSync(record).isDirectory()) {
		rmSync(record, { recursive: true })
		renameSync(`${record}.kept`, record)
	}
	const output = String(result.output)
	if (output.endsWith('nothing run')) return seen({ lot, ended: `${result.exitCode} nothing run` })
	const replayed = output.includes('reused')
	return seen({ lot, ended: replayed ? `${result.exitCode} replayed` : result.exitCode })
}

/**
 * A `gate --full` of its own process, killed once `holder` holds: `GENHOLD` in a generator, `SLOW` in a step, `HELD`
 * before its record.
 */
async function killed(params: {
	lot: StepLot
	holder: 'GENHOLD' | 'SLOW' | 'HELD'
	fail?: string
}): Promise<Seen> {
	const { lot, holder } = params
	const temporary = temporaryFolder('dialecte-gate-killed-')
	const marker = join(temporary, 'holding')
	const run = spawn(process.execPath, [CLI_SOURCE, 'gate', '--full', '--no-reuse'], {
		cwd: lot.worktree,
		env: {
			...process.env,
			TMPDIR: temporary,
			DIALECTE_SCRATCH: temporary,
			FAIL: params.fail ?? '',
			[holder]: marker,
		},
		stdio: 'ignore',
	})
	const exited = new Promise<string>((resolveExit) =>
		run.on('exit', (code, signal) => resolveExit(signal ?? `exit ${code}`)),
	)
	let sleeper: number | undefined
	try {
		while (sleeper === undefined && run.exitCode === null && run.signalCode === null) {
			await new Promise((resolveWait) => setTimeout(resolveWait, 50))
			const text = existsSync(marker) ? readFileSync(marker, 'utf8').trim() : ''
			if (/^\d+$/.test(text)) sleeper = Number(text)
		}
		run.kill('SIGKILL')
		const ended = await exited
		rmSync(join(lot.worktree, 'held.bin'), { force: true })
		return seen({ lot, ended })
	} finally {
		run.kill('SIGKILL')
		if (sleeper !== undefined) killQuietly({ pid: sleeper })
	}
}

function failed(params: { kind: 'fast' | 'full'; step: string; folder: string }): string {
	const { kind, step, folder } = params
	return `gate --${kind} failed at its ${step} step on this tree: fix it, then run dialecte gate --${kind} --no-reuse in ${folder}`
}

function unfinished(folder: string): string {
	return `gate --full is unfinished on this tree: run dialecte gate --full in ${folder} to its end`
}

type Scenario = {
	/** What each thing done showed, and the text of a file where a case reads one. */
	observed: (lot: StepLot) => Promise<(Seen | string)[]>
	expected: (folder: string) => (Seen | string)[]
}

const SCENARIOS: [string, Scenario][] = [
	[
		'`runGate`, a fast gate red at `rules` after a green full one -> failing until a green fast or full gate',
		{
			async observed(lot) {
				return [
					await ran({ lot, mode: 'full' }),
					await ran({ lot, mode: 'fast', fail: 'rules' }),
					await ran({ lot, mode: 'fast' }),
					await ran({ lot, mode: 'fast', fail: 'rules' }),
					await ran({ lot, mode: 'full' }),
					// a release run opens and clears as a full one
					await ran({ lot, mode: 'release', fail: 'suite' }),
					await ran({ lot, mode: 'fast' }),
					await ran({ lot, mode: 'release' }),
					// a green run of another package answers nothing
					await ran({ lot, mode: 'full', folder: 'packages/a', fail: 'suite-a' }),
					await ran({ lot, mode: 'full', folder: 'packages/b' }),
					await ran({ lot, mode: 'full', folder: 'packages/a' }),
				]
			},
			expected(folder) {
				const fastRed = failed({ kind: 'fast', step: 'rules', folder })
				const releaseRed = failed({ kind: 'full', step: 'suite', folder })
				const packageRed = `gate --full in packages/a failed at its suite-a step on this tree: fix it, then run dialecte gate --full --no-reuse in ${join(folder, 'packages/a')}`
				return [
					{ ended: 0, refusal: undefined },
					{ ended: 1, refusal: fastRed },
					{ ended: 0, refusal: undefined },
					{ ended: 1, refusal: fastRed },
					{ ended: 0, refusal: undefined },
					{ ended: 1, refusal: releaseRed },
					{ ended: 0, refusal: releaseRed },
					{ ended: 0, refusal: undefined },
					{ ended: 1, refusal: packageRed },
					{ ended: 0, refusal: packageRed },
					{ ended: 0, refusal: undefined },
				]
			},
		},
	],
	[
		'`runGate`, a full gate killed with no step failed -> unfinished, then passing after a green fast gate, replayed or run',
		{
			async observed(lot) {
				return [
					await ran({ lot, mode: 'fast' }),
					await killed({ lot, holder: 'SLOW' }),
					await ran({ lot, mode: 'fast', replay: true }),
					await killed({ lot, holder: 'SLOW' }),
					await ran({ lot, mode: 'fast' }),
					await killed({ lot, holder: 'SLOW' }),
					await ran({ lot, mode: 'full' }),
					await killed({ lot, holder: 'GENHOLD' }),
					await ran({ lot, mode: 'fast' }),
				]
			},
			expected(folder) {
				const stopped = { ended: 'SIGKILL', refusal: unfinished(folder) }
				return [
					{ ended: 0, refusal: undefined },
					stopped,
					{ ended: '0 replayed', refusal: undefined },
					stopped,
					{ ended: 0, refusal: undefined },
					stopped,
					{ ended: 0, refusal: undefined },
					stopped,
					{ ended: 0, refusal: undefined },
				]
			},
		},
	],
	[
		'`runGate`, a full gate killed after a failed step, before its record -> failing, and still so after a green fast gate',
		{
			async observed(lot) {
				return [
					await ran({ lot, mode: 'fast' }),
					await killed({ lot, holder: 'HELD', fail: 'suite' }),
					// a run started and stopped after it replaces nothing
					await killed({ lot, holder: 'SLOW' }),
					// a red run clears nothing
					await ran({ lot, mode: 'fast', fail: 'rules' }),
					await ran({ lot, mode: 'fast' }),
				]
			},
			expected(folder) {
				const fullRed = failed({ kind: 'full', step: 'suite', folder })
				const fastRed = failed({ kind: 'fast', step: 'rules', folder })
				return [
					{ ended: 0, refusal: undefined },
					{ ended: 'SIGKILL', refusal: fullRed },
					{ ended: 'SIGKILL', refusal: fullRed },
					{ ended: 1, refusal: `${fullRed}; ${fastRed}` },
					{ ended: 0, refusal: fullRed },
				]
			},
		},
	],
	[
		'`runGate`, a failed step that also moves the tree (no record written) -> failing on the tree it read',
		{
			async observed(lot) {
				const first = await ran({ lot, mode: 'fast' })
				const moved = await ran({ lot, mode: 'full', moves: true })
				git({ root: lot.worktree, args: ['checkout', '-q', '--', 'src'] })
				const restored = seen({ lot, ended: 'restored' })
				const generated = await ran({ lot, mode: 'full', generates: true, fail: 'suite' })
				git({ root: lot.worktree, args: ['commit', '-qam', 'feat: generated'] })
				return [first, moved, restored, generated, seen({ lot, ended: 'committed' })]
			},
			expected(folder) {
				const red = failed({ kind: 'full', step: 'moves', folder })
				return [
					{ ended: 0, refusal: undefined },
					{ ended: 1, refusal: red },
					{ ended: 'restored', refusal: red },
					// the committed HEAD is still the tree before the generators
					{ ended: 1, refusal: red },
					{ ended: 'committed', refusal: failed({ kind: 'full', step: 'suite', folder }) },
				]
			},
		},
	],
	[
		'`runGate`, a start that cannot follow the generated tree -> nothing run, and the gate step ended',
		{
			async observed(lot) {
				writeFiles({ root: lot.worktree, files: { 'src/generated.py': 'value = 2\n' } })
				git({ root: lot.worktree, args: ['commit', '-qam', 'feat: generated'] })
				const first = await ran({ lot, mode: 'fast' })
				writeFiles({ root: lot.worktree, files: { 'src/generated.py': 'value = 1\n' } })
				// its `moves` step would write src/size.py, were a list step run
				const refused = await ran({ lot, mode: 'full', generates: true, moves: true, blocks: true })
				const source = readFileSync(join(lot.worktree, 'src/size.py'), 'utf8')
				const events = eventsOfStep({ lot, step: 'gate-full' }).flatMap((event) =>
					event.kind === 'step.end' ? [event.kind, event.exit] : [event.kind],
				)
				return [first, refused, source, seen({ lot, ended: events.join(' ') })]
			},
			expected() {
				return [
					{ ended: 0, refusal: undefined },
					{ ended: '1 nothing run', refusal: undefined },
					'def size():\n    return 3\n',
					{ ended: 'step.start step.end 1', refusal: undefined },
				]
			},
		},
	],
	[
		'`runGate`, a fast gate stopped at hygiene -> failing on that tree, naming hygiene',
		{
			async observed(lot) {
				const first = await ran({ lot, mode: 'fast' })
				writeFiles({
					root: lot.worktree,
					files: { 'src/size.py': 'def size():\n    return 4\n' },
				})
				git({ root: lot.worktree, args: ['add', 'src/size.py'] })
				const staged = await ran({ lot, mode: 'fast' })
				git({ root: lot.worktree, args: ['commit', '-qm', 'feat: x'] })
				return [first, staged, seen({ lot, ended: 'committed' })]
			},
			expected(folder) {
				return [
					{ ended: 0, refusal: undefined },
					// the committed HEAD is still the tree before the staged change
					{ ended: 1, refusal: undefined },
					{ ended: 'committed', refusal: failed({ kind: 'fast', step: 'hygiene', folder }) },
				]
			},
		},
	],
]

describe(
	'a gate that did not pass stays on the lot tests record',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it.each(SCENARIOS)('%s', async (_title, scenario) => {
			const lot = gateLot()

			const observed = await scenario.observed(lot)

			expect(observed).toEqual(scenario.expected(lot.worktree))
		})
	},
)
