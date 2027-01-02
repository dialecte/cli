/**
 * A lot whose full gate went red at a step that counts no test cannot be landed nor approved (FSR-1): real `gate` runs
 * of a lot pushed to a bare origin, then `lot land` and what `lot approve` refuses on, the host and its checks faked.
 * And a gate whose generator fails after changing the tree (D5): the refusal both read.
 */
import { existsSync, readFileSync, realpathSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { createBriefWorkspace, writeStoreLot } from '../../test/brief-workspace.ts'
import { FIXTURE_TEMPLATE_PATH } from '../../test/change-request-template.constants.ts'
import { recordingHost } from '../../test/land-lot.ts'
import { cliTemplate } from '../../test/lot-describe.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { createStepLot } from '../../test/step-events-lot.ts'
import { LANDING_LINES } from '../lib/handover/land-lot.constants.ts'
import { landLot } from '../lib/handover/land-lot.ts'
import { testEvidenceRefusalOf } from '../lib/tdd/test-evidence.ts'
import { runGate } from './gate.ts'
import { approvalRefusals } from './lot-approve-readiness.ts'
import { LOT_APPROVE_LINES } from './lot-approve.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StepLot } from '../../test/step-events-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NAME = '0001-repo-x'

type PushedLot = { name: string; lotFolder: string; worktree: string; branch: string }

/** A pytest-style step failing while `FAIL` names it. */
function failingWhenNamed(name: string): string {
	return `case " $FAIL " in *" ${name} "*) echo "1 failed, 1 passed in 0.01s"; exit 1;; esac; echo "2 passed in 0.01s"`
}

/** A lot of the store one commit ahead of the `main` its bare origin holds, cut from that `main`. */
function pushedLot(): PushedLot {
	const workspace = createBriefWorkspace()
	const repository = workspace.repository
	const gate = {
		fast: [
			{ name: 'tests', run: failingWhenNamed('tests'), counts: 'tests' },
			{ name: 'rules', run: failingWhenNamed('rules') },
		],
		full: [{ name: 'suite', run: failingWhenNamed('suite') }],
	}
	writeFiles({
		root: repository,
		files: {
			[FIXTURE_TEMPLATE_PATH]: cliTemplate(),
			'package.json': `${JSON.stringify({ name: 'demo', dialecte: { gate } })}\n`,
			'.gitignore': 'node_modules\n.dialecte\n',
		},
	})
	git({ root: repository, args: ['add', '-A'] })
	git({ root: repository, args: ['commit', '-qm', 'chore: package'] })
	const origin = join(temporaryFolder('dialecte-gate-origin-'), 'origin.git')
	git({ root: repository, args: ['init', '-q', '--bare', '-b', 'main', origin] })
	git({ root: repository, args: ['remote', 'add', 'origin', origin] })
	git({ root: repository, args: ['push', '-q', '-u', 'origin', 'main'] })
	const base = {
		ref: 'main',
		commit: git({ root: repository, args: ['rev-parse', 'main'] }).trim(),
	}
	const branch = 'feat/x'
	const path = join(workspace.workspace, '.worktrees', NAME)
	git({ root: repository, args: ['worktree', 'add', '-q', '-b', branch, path, 'main'] })
	const worktree = realpathSync(path)
	writeFiles({ root: worktree, files: { 'src/size.py': 'def size():\n    return 3\n' } })
	git({ root: worktree, args: ['add', '-A', 'src'] })
	git({ root: worktree, args: ['commit', '-qm', 'feat: x'] })
	const lotFolder = writeStoreLot({
		workspace,
		name: NAME,
		scope: ['src/'],
		branch,
		repository,
		worktree,
		base,
	})
	return { name: NAME, lotFolder, worktree, branch }
}

async function ran(params: {
	lot: PushedLot
	mode: 'fast' | 'full'
	fail?: string
}): Promise<number> {
	vi.stubEnv('FAIL', params.fail ?? '')
	const result = await runGate({
		cwd: params.lot.worktree,
		argv: [`--${params.mode}`, '--no-reuse'],
	})
	vi.stubEnv('FAIL', '')
	return result.exitCode
}

/** What `lot approve` would refuse the lot for, its pull request open and `ci-ok` green on its head. */
function approveRefusalsOf(lot: PushedLot): string[] {
	const head = git({ root: lot.worktree, args: ['rev-parse', 'HEAD'] }).trim()
	return approvalRefusals({
		place: {
			lot: lot.name,
			lotFolder: lot.lotFolder,
			worktree: lot.worktree,
			branch: lot.branch,
			baseRef: 'origin/main',
			state: 'ready',
		},
		changeRequest: {
			number: 7,
			url: 'https://host.test/pull/7',
			title: 'feat: x',
			body: '',
			state: 'open',
			draft: true,
			queued: false,
			head,
			base: 'main',
		},
		checks: {
			head,
			state: 'green',
			failing: [],
			pending: [],
			checks: [{ name: 'ci-ok', outcome: 'passed' }],
		},
		landed: head,
		queue: undefined,
		reopenRead: { reason: undefined },
	})
}

function failed(params: { kind: 'fast' | 'full'; step: string; folder: string }): string {
	const { kind, step, folder } = params
	return `gate --${kind} failed at its ${step} step on this tree: fix it, then run dialecte gate --${kind} --no-reuse in ${folder}`
}

const SCENARIOS: [string, { reds: { mode: 'fast' | 'full'; fail: string }[] }][] = [
	[
		'a scratch lot: green fast, full red at a pytest-style step without `counts` -> `landLot` exits 1 and `approvalRefusals` names the step',
		// the red fast gate after the red full one clears nothing
		{
			reds: [
				{ mode: 'full', fail: 'suite' },
				{ mode: 'fast', fail: 'rules' },
			],
		},
	],
]

describe(
	'lot land and lot approve after a red gate',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it.each(SCENARIOS)('%s', async (_title, { reds }) => {
			const lot = pushedLot()
			const exits = [await ran({ lot, mode: 'fast' })]
			for (const red of reds) {
				const exit = await ran({ lot, ...red })
				exits.push(exit)
			}

			const landed = landLot({
				lot: lot.name,
				worktree: lot.worktree,
				branch: lot.branch,
				base: 'main',
				lotFolder: lot.lotFolder,
				host: recordingHost().host,
				now: new Date(),
			})
			const refusals = approveRefusalsOf(lot)

			const folder = lot.worktree
			const reason = [
				failed({ kind: 'full', step: 'suite', folder }),
				failed({ kind: 'fast', step: 'rules', folder }),
			].join('; ')
			expect({ exits, landed, refusals }).toEqual({
				exits: [0, 1, 1],
				landed: {
					exitCode: 1,
					lines: [LANDING_LINES.failingTests.replace('{reason}', () => reason)],
				},
				refusals: [LOT_APPROVE_LINES.failingTests.replace('{reason}', () => reason)],
			})
		})
	},
)

const TESTS = { name: 'tests', run: 'echo "2 passed in 0.01s"', counts: 'tests' as const }
const SCHEMA = { name: 'schema', run: 'npm run schema:check' }
const TYPES = { name: 'types', run: 'npm run types:check' }
const MOVES = {
	name: 'moves',
	run: 'if [ -n "$MOVES" ]; then echo "# moved" >> src/size.py; exit 1; fi',
}

/** A generator's last command: it fails while `BROKEN` names it, what it wrote left in place. */
function breaksWhenNamed(name: string): string {
	return `if [ "$BROKEN" = ${name} ]; then exit 1; fi`
}

/**
 * `schema:generate` rewrites a committed file under `GENERATE`; with `BLOCKED` naming the tests record it then puts a
 * folder in its place, so no write of it succeeds. `types:generate` writes nothing.
 */
const SCRIPTS = {
	'schema:check': 'true',
	'schema:generate': `if [ -n "$GENERATE" ]; then echo "value = 2" > src/generated.py; fi; if [ -n "$BLOCKED" ]; then mv "$BLOCKED" "$BLOCKED.kept" && mkdir "$BLOCKED"; fi; ${breaksWhenNamed('schema')}`,
	'types:check': 'true',
	'types:generate': breaksWhenNamed('types'),
}

/** `generated` is the committed file `schema:generate` rewrites to `value = 2`. */
function generatingLot(generated = 'value = 2\n'): StepLot {
	return createStepLot({
		fast: [SCHEMA, TESTS],
		full: [SCHEMA, TYPES, MOVES, TESTS],
		extraPackage: { scripts: SCRIPTS },
		files: {
			'src/size.py': 'def size():\n    return 3\n',
			'src/generated.py': generated,
		},
	})
}

/** What a generator case sees after one run: how it ended, and what `lot land` would now be refused for. */
type Seen = { ended: number | string; refusal: string | undefined }

/**
 * One gate run; `breaks` names the generator that fails, after what it wrote. A `--full` one would write `src/size.py`
 * at its `moves` step, were a list step run.
 */
async function ranGenerating(params: {
	lot: StepLot
	mode: 'fast' | 'full'
	/** The committed generated file is stale in the worktree, and `schema:generate` writes it back. */
	stale?: true
	/** `schema:generate` writes its file over a worktree left as HEAD has it. */
	rewrites?: true
	breaks?: 'schema' | 'types'
	/** The generators leave the tests record unwritable; it is put back after the run. */
	blocks?: true
}): Promise<Seen> {
	const { lot, mode } = params
	const record = join(lot.lotFolder, 'tests.json')
	if (params.stale) writeFiles({ root: lot.worktree, files: { 'src/generated.py': 'value = 1\n' } })
	vi.stubEnv('GENERATE', params.stale || params.rewrites ? '1' : '')
	vi.stubEnv('MOVES', params.breaks ? '1' : '')
	vi.stubEnv('BROKEN', params.breaks ?? '')
	vi.stubEnv('BLOCKED', params.blocks ? record : '')
	const result = await runGate({ cwd: lot.worktree, argv: [`--${mode}`, '--no-reuse'] })
	if (existsSync(`${record}.kept`) && statSync(record).isDirectory()) {
		rmSync(record, { recursive: true })
		renameSync(`${record}.kept`, record)
	}
	const nothingRun = String(result.output).endsWith('nothing run')
	return {
		ended: nothingRun ? `${result.exitCode} nothing run` : result.exitCode,
		refusal: testEvidenceRefusalOf({ lotFolder: lot.lotFolder, worktree: lot.worktree }),
	}
}

/** What `lot land` would be refused for with the stale tree committed; the lot is put back after. */
function refusalOnStaleTree(lot: StepLot): string | undefined {
	writeFiles({ root: lot.worktree, files: { 'src/generated.py': 'value = 1\n' } })
	git({ root: lot.worktree, args: ['commit', '-qam', 'feat: stale'] })
	const refusal = testEvidenceRefusalOf({ lotFolder: lot.lotFolder, worktree: lot.worktree })
	git({ root: lot.worktree, args: ['reset', '-q', '--hard', 'HEAD~1'] })
	return refusal
}

/** What `lot land` is refused for once the files the generator wrote are checked out again. */
function restored(lot: StepLot): Seen {
	git({ root: lot.worktree, args: ['checkout', '-q', '--', 'src'] })
	const refusal = testEvidenceRefusalOf({ lotFolder: lot.lotFolder, worktree: lot.worktree })
	return { ended: 'restored', refusal }
}

describe(
	'a gate whose generator fails after changing the tree',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('`runGate`, a generator that fails after changing the tree -> failing on the tree it left', async () => {
			const lot = generatingLot()

			const observed = [
				await ranGenerating({ lot, mode: 'fast' }),
				await ranGenerating({ lot, mode: 'fast', stale: true, breaks: 'schema' }),
				await ranGenerating({ lot, mode: 'full' }),
				// the first generator changes the tree, the second fails
				await ranGenerating({ lot, mode: 'full', stale: true, breaks: 'types' }),
				await ranGenerating({ lot, mode: 'full' }),
				// the failures are also on the tree before the generators
				{ ended: 'stale committed', refusal: refusalOnStaleTree(lot) },
				// the start cannot follow the tree: nothing run
				await ranGenerating({ lot, mode: 'full', stale: true, breaks: 'schema', blocks: true }),
			]
			const left = {
				source: readFileSync(join(lot.worktree, 'src/size.py'), 'utf8'),
				status: git({ root: lot.worktree, args: ['status', '--porcelain', 'src'] }),
			}

			// HEAD is clean and the generator leaves its tree: the failure stays on it too
			const mirror = generatingLot('value = 3\n')
			const away = [
				await ranGenerating({ lot: mirror, mode: 'fast' }),
				await ranGenerating({ lot: mirror, mode: 'fast', rewrites: true, breaks: 'schema' }),
				restored(mirror),
				await ranGenerating({ lot: mirror, mode: 'full' }),
				await ranGenerating({ lot: mirror, mode: 'full', rewrites: true, breaks: 'schema' }),
				restored(mirror),
			]

			const passing = { ended: 0, refusal: undefined }
			const folder = lot.worktree
			const fastRed = failed({ kind: 'fast', step: 'schema:generate', folder })
			const fullRed = failed({ kind: 'full', step: 'types:generate', folder })
			function mirrorRed(kind: 'fast' | 'full'): string {
				return failed({ kind, step: 'schema:generate', folder: mirror.worktree })
			}
			expect({ observed, left, away }).toEqual({
				observed: [
					passing,
					{ ended: 1, refusal: fastRed },
					passing,
					{ ended: 1, refusal: fullRed },
					passing,
					{ ended: 'stale committed', refusal: `${fastRed}; ${fullRed}` },
					{ ended: '1 nothing run', refusal: undefined },
				],
				left: { source: 'def size():\n    return 3\n', status: '' },
				away: [
					passing,
					{ ended: 1, refusal: mirrorRed('fast') },
					{ ended: 'restored', refusal: mirrorRed('fast') },
					passing,
					{ ended: 1, refusal: mirrorRed('full') },
					{ ended: 'restored', refusal: mirrorRed('full') },
				],
			})
		})
	},
)
