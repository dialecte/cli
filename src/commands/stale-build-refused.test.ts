/**
 * `dialecte gate` from a stale build, the commit hook included, runs no step: it names the two commits, the rebuild
 * and the sources route, `DIALECTE_JUDGE` for the hook. Main's sources run the hook beside the stale `dist/`.
 * The help of the four guarded commands states the refusal among its notes and its exit-code lines (M1).
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { isolateState } from '../../test/cli-floor-workspace.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { createSelfJudgeWorkspace } from '../../test/self-judge-workspace.ts'
import { GATE_DEFINITION } from '../lib/command-map/definitions/gate.constants.ts'
import { HANDOVER_DEFINITION } from '../lib/command-map/definitions/handover.constants.ts'
import { LOT_DEFINITION } from '../lib/command-map/definitions/lot.constants.ts'
import { TDD_DEFINITION } from '../lib/command-map/definitions/tdd.constants.ts'
import { renderCommandSection } from '../lib/command-map/render-help.ts'
import { runningJudge } from '../lib/judge/running-judge.ts'
import { runGate } from './gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CommandDefinition } from '../lib/command-map/command-map.types.ts'
import type { Judge } from '../lib/judge/judge.types.ts'

vi.mock('../lib/judge/running-judge.ts', function mockedRunningJudge() {
	return { runningJudge: vi.fn() }
})

const SHORT_SHA = 7

/**
 * A cli repository whose HEAD moved its sources after the running cli's commit; its one step, of `--fast` and of
 * the hook, leaves `marker` when it runs.
 */
function movedRepository(from: Judge['from']): {
	main: string
	marker: string
	built: string
	head: string
} {
	const { main, outside } = createSelfJudgeWorkspace()
	const marker = join(outside, 'step-ran')
	const built = git({ root: main, args: ['rev-parse', 'HEAD'] }).trim()
	const manifest = JSON.parse(readFileSync(join(main, 'package.json'), 'utf8')) as object
	const step = { name: 'check', run: `touch '${marker}'` }
	const dialecte = { gate: { fast: [step], hook: [step] } }
	writeFiles({
		root: main,
		files: {
			'package.json': `${JSON.stringify({ ...manifest, dialecte }, null, 2)}\n`,
			'src/cli.ts': 'export const moved = 1\n',
		},
	})
	git({ root: main, args: ['add', '-A'] })
	git({ root: main, args: ['commit', '-q', '-m', 'chore: move'] })
	vi.mocked(runningJudge).mockReturnValue({ version: 1, commit: built, dirty: false, from })
	return { main, marker, built, head: git({ root: main, args: ['rev-parse', 'HEAD'] }).trim() }
}

/** The words every exit-code line of the stale-build refusal holds, and no other exit-code line. */
const STALE_WORDS = 'the cli is a stale build'

const TDD_STALE_NOTE =
	"stale-build - a stale build judges nothing, read after the self-judge guard: a built cli in a git checkout of the cli whose stamped commit does not hold the checkout's build sources as HEAD does, or that git does not hold, runs nothing, whatever repository it acts on (exit 2, naming the built commit and HEAD; --json { schema, error, next: null }); a rebuild may be running after a merge, so run the command again; if still refused, npm run build in the checkout, and while that build fails run the checkout's own sources, node <checkout>/src/cli.ts tdd …; an installed cli and a run from the sources are never stale"

const LOT_STALE_NOTE =
	"every verb - a stale build judges nothing, read after the self-judge guard: a built cli in a git checkout of the cli whose stamped commit does not hold the checkout's build sources as HEAD does, or that git does not hold, runs nothing, whatever repository it acts on (exit 2, naming the built commit and HEAD; --json { schema, error, next: null }); a rebuild may be running after a merge, so run the command again; if still refused, npm run build in the checkout, and while that build fails run the checkout's own sources, node <checkout>/src/cli.ts lot …; an installed cli and a run from the sources are never stale"

const HANDOVER_STALE_NOTE =
	"stale-build - a stale build judges nothing, read after the self-judge guard: a built cli in a git checkout of the cli whose stamped commit does not hold the checkout's build sources as HEAD does, or that git does not hold, runs nothing, whatever repository it acts on (exit 2, naming the built commit and HEAD; --json { schema, error, next: null }); a rebuild may be running after a merge, so run the command again; if still refused, npm run build in the checkout, and while that build fails run the checkout's own sources, node <checkout>/src/cli.ts handover …; an installed cli and a run from the sources are never stale"

const GATE_STALE_NOTE =
	"stale-build - a stale build judges nothing, read after the self-judge guard in every mode (--hook and --commit-msg included): a built cli in a git checkout of the cli whose stamped commit does not hold the checkout's build sources as HEAD does, or that git does not hold, runs no step, whatever repository it acts on (exit 2, naming the built commit and HEAD; --json { schema, error, next: null }); a rebuild may be running after a merge, so run the command again; if still refused, npm run build in the checkout, and while that build fails run the checkout's own sources, node <checkout>/src/cli.ts gate …, the commit hook with DIALECTE_JUDGE=<checkout>/src/cli.ts set before git commit; an installed cli and a run from the sources are never stale"

const VERB_STALE_EXIT_LINE =
	"2  every verb: the cli is a stale build, its checkout's build sources no longer those it was built from (run the command again, then npm run build or the checkout's sources); nothing done"

const GATE_STALE_EXIT_LINE =
	"2  the cli is a stale build, its checkout's build sources no longer those it was built from (run the command again, then npm run build or the checkout's sources, named by DIALECTE_JUDGE in a commit hook); no step run"

/** The printed help of `definition`, one trimmed line each. */
function helpLinesOf(definition: CommandDefinition): string[] {
	return renderCommandSection(definition)
		.split('\n')
		.map(function trimmed(line) {
			return line.trim()
		})
}

/** The fragments of `fragments` the text holds, each after the one before. */
function foundInOrder(params: { text: string; fragments: readonly string[] }): string[] {
	const found: string[] = []
	let from = 0
	for (const fragment of params.fragments) {
		const at = params.text.indexOf(fragment, from)
		if (at === -1) continue
		found.push(fragment)
		from = at + fragment.length
	}
	return found
}

describe('runGate: a stale build', () => {
	afterEach(function restoreEnvironment() {
		vi.unstubAllEnvs()
	})

	const ROWS = [
		{ name: 'T3 gate --fast -> refused, no step run', argv: ['--fast'] },
		{ name: 'T3 gate --hook -> refused, no step run', argv: ['--hook'] },
	]

	it.each(ROWS)('$name', async ({ argv }) => {
		isolateState()
		const { main, marker, built, head } = movedRepository('build')
		const fragments = [
			'npm run build',
			`node ${main}/src/cli.ts gate`,
			`DIALECTE_JUDGE=${main}/src/cli.ts`,
		]

		const result = await runGate({ cwd: main, argv, invokedPath: join(main, 'dist', 'cli.js') })

		const text = result.output.toString()
		expect({
			exitCode: result.exitCode,
			stepRan: existsSync(marker),
			names: [built, head].map((sha) => text.includes(sha.slice(0, SHORT_SHA))),
			said: foundInOrder({ text, fragments }),
		}).toEqual({ exitCode: 2, stepRan: false, names: [true, true], said: fragments })
	})

	it("T6 main's sources run gate --hook beside a stale dist/ -> the step runs", async () => {
		isolateState()
		const { main, marker } = movedRepository('source')

		const result = await runGate({
			cwd: main,
			argv: ['--hook'],
			invokedPath: join(main, 'src', 'cli.ts'),
		})

		expect({ exitCode: result.exitCode, stepRan: existsSync(marker) }).toEqual({
			exitCode: 0,
			stepRan: true,
		})
	})
})

describe('the help of the four guarded commands states the stale-build refusal (M1)', () => {
	it.each([
		{ command: 'tdd', definition: TDD_DEFINITION, note: TDD_STALE_NOTE, exitLines: [] },
		{
			command: 'lot',
			definition: LOT_DEFINITION,
			note: LOT_STALE_NOTE,
			exitLines: [VERB_STALE_EXIT_LINE],
		},
		{
			command: 'handover',
			definition: HANDOVER_DEFINITION,
			note: HANDOVER_STALE_NOTE,
			exitLines: [VERB_STALE_EXIT_LINE],
		},
		{
			command: 'gate',
			definition: GATE_DEFINITION,
			note: GATE_STALE_NOTE,
			exitLines: [GATE_STALE_EXIT_LINE],
		},
	])(
		'M1 $command --help holds the stale-build note and its stale-build exit-code lines',
		({ definition, note, exitLines }) => {
			const printed = helpLinesOf(definition)

			expect({
				inNotes: (definition.entry.notes ?? []).includes(note),
				printed: printed.join(' ').includes(note),
				exitLines: printed.filter(function isStaleExitLine(line) {
					return line.startsWith('2  ') && line.includes(STALE_WORDS)
				}),
			}).toEqual({ inNotes: true, printed: true, exitLines })
		},
	)
})
