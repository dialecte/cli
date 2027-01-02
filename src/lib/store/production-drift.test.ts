/**
 * `tdd red` in a store lot's own worktree, against what the last edit station handed over: it refuses production that
 * changed since, each file judged by its own package; everything else it takes without a word.
 */
import { chmodSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { setInputs } from '../../../test/gate-generator-lot.ts'
import { runGateIn } from '../../../test/scratch-checks.ts'
import { git } from '../../../test/scratch-repository.ts'
import {
	ADD,
	FAILING_TEST,
	REORDERED_ADD,
	TEST_FILE,
} from '../../../test/tdd-drift-lot.constants.ts'
import * as drift from '../../../test/tdd-drift-lot.ts'
import { generatorWriterPackage } from '../../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const ONE = 'export const one = 1\n'
const TWO = 'export const one = 2\n'
const GONE = 'src/gone.ts'
/** A committed file under a `.dialecte/` folder: the state hash leaves that folder out. */
const RECORD = 'src/data/.dialecte/data.json'

const BASE_FILES = {
	[GONE]: ONE,
	'.gitignore': 'node_modules\n.dialecte/\nsrc/ignored.ts\n',
}

const HEAD_LINE =
	'tdd red: refused: production changed after the last edit station ended ({station}, run {run}, {at}) and no edit station is open (paths from the repository top; a committed change counts too):'
const ROUTE_LINE =
	'undo each change in the worktree (no commit is needed), then run tdd red again: git show {tree}:<file> prints what the station handed over, a deleted file is written back from it, a file it did not hold moves out of the worktree; the file mode counts (git ls-tree {tree} <file> shows it)'
const WHY_LINE =
	'to make a case fail, edit its test in a test-writer station, never production; a change of production that is meant, one a commit hook made too, is undone first, then made again in the next implementer or fixer station'

function fileLineOf(file: string): string {
	return `  production: ${file}`
}

function deletedLineOf(file: string): string {
	return `  production: ${file} (deleted)`
}

/** The whole refusal over `files` against the last station end of the lot. */
function refusalOf(params: { end: ReturnType<typeof drift.lastEndOf>; files: string[] }): string {
	const { station, run, at, tree } = params.end
	return [
		HEAD_LINE.replace('{station}', station).replace('{run}', run).replace('{at}', at),
		...params.files,
		ROUTE_LINE.replaceAll('{tree}', tree),
		WHY_LINE,
	].join('\n')
}

const WHOLE_REFUSALS = [
	{
		title: 'one file changed',
		change: (root: string) => drift.put({ root, file: 'src/add.ts', content: REORDERED_ADD }),
		files: [fileLineOf('src/add.ts')],
	},
	{
		title: 'two files, one of them deleted',
		change: (root: string) => {
			drift.put({ root, file: 'src/add.ts', content: REORDERED_ADD })
			rmSync(join(root, GONE))
		},
		files: [fileLineOf('src/add.ts'), deletedLineOf(GONE)],
	},
]

/** A lot the test-writer handed over, changed by `after`. */
async function changedAfterWriter(after: (root: string) => void): Promise<string> {
	const { root } = await drift.writerEndedLot({ files: BASE_FILES })
	after(root)
	return root
}

/** A lot the implementer handed over after `change`, then changed by `after`. */
async function changedAfterImplementer(params: {
	change: (root: string) => void
	after: (root: string) => void
}): Promise<string> {
	const { root } = await drift.implementerEndedLot({ change: params.change, files: BASE_FILES })
	params.after(root)
	return root
}

const DRIFTED = [
	{
		title: 'a file of the base deleted',
		arrange: () => changedAfterWriter((root) => rmSync(join(root, GONE))),
		files: [deletedLineOf(GONE)],
	},
	{
		title: 'a file a station added, then deleted',
		arrange: () =>
			changedAfterImplementer({
				change: (root) => drift.put({ root, file: 'src/added.ts', content: ONE }),
				after: (root) => rmSync(join(root, 'src/added.ts')),
			}),
		files: [deletedLineOf('src/added.ts')],
	},
	{
		title: "a file a station changed, put back to HEAD's content",
		arrange: () =>
			changedAfterImplementer({
				change: (root) => drift.put({ root, file: 'src/add.ts', content: REORDERED_ADD }),
				after: (root) => drift.put({ root, file: 'src/add.ts', content: ADD }),
			}),
		files: [fileLineOf('src/add.ts')],
	},
	{
		title: 'a change committed',
		arrange: () =>
			changedAfterWriter((root) => {
				drift.put({ root, file: 'src/add.ts', content: REORDERED_ADD })
				drift.commitAll(root)
			}),
		files: [fileLineOf('src/add.ts')],
	},
	{
		title: 'an untracked production file added',
		arrange: () =>
			changedAfterWriter((root) => drift.put({ root, file: 'src/added.ts', content: ONE })),
		files: [fileLineOf('src/added.ts')],
	},
	{
		title: 'an untracked file the station left, changed',
		arrange: () =>
			changedAfterImplementer({
				change: (root) => drift.put({ root, file: 'src/added.ts', content: ONE }),
				after: (root) => drift.put({ root, file: 'src/added.ts', content: TWO }),
			}),
		files: [fileLineOf('src/added.ts')],
	},
	{
		title: 'a mode alone',
		arrange: () => changedAfterWriter((root) => chmodSync(join(root, 'src/add.ts'), 0o755)),
		files: [fileLineOf('src/add.ts')],
	},
]

const KEPT = [
	{
		title: "the station's work committed unchanged",
		arrange: () =>
			changedAfterImplementer({
				change: (root) => drift.put({ root, file: 'src/add.ts', content: REORDERED_ADD }),
				after: drift.commitAll,
			}),
	},
	{
		title: 'a committed file under .dialecte/ changed and committed',
		arrange: async () => {
			const made = drift.createDriftLot()
			const { root } = made
			drift.put({ root, file: RECORD, content: ONE })
			git({ root, args: ['add', '-f', RECORD] })
			git({ root, args: ['commit', '-q', '--no-verify', '-m', 'chore: a record'] })
			await drift.runStation({
				...made,
				station: 'test-writer',
				change: () => drift.put({ root, file: TEST_FILE, content: FAILING_TEST }),
			})
			drift.put({ root, file: RECORD, content: TWO })
			git({ root, args: ['add', '-f', RECORD] })
			git({ root, args: ['commit', '-q', '--no-verify', '-m', 'chore: a record again'] })
			return root
		},
	},
	{
		title: 'a git-ignored file added',
		arrange: () =>
			changedAfterWriter((root) => drift.put({ root, file: 'src/ignored.ts', content: ONE })),
	},
	{
		title: "a file put back to the station's content",
		arrange: () =>
			changedAfterImplementer({
				change: (root) => drift.put({ root, file: 'src/add.ts', content: REORDERED_ADD }),
				after: (root) => {
					drift.put({ root, file: 'src/add.ts', content: ADD })
					drift.put({ root, file: 'src/add.ts', content: REORDERED_ADD })
				},
			}),
	},
	{
		title: 'no edit station has ended yet',
		arrange: async () => {
			const { root } = drift.createDriftLot()
			drift.put({ root, file: TEST_FILE, content: FAILING_TEST })
			drift.put({ root, file: 'src/add.ts', content: REORDERED_ADD })
			return root
		},
	},
	{
		title: 'an implementer is open',
		arrange: () => openStationChange('implementer'),
	},
	{
		title: 'an implementer-strong is open',
		arrange: () => openStationChange('implementer-strong'),
	},
	{
		title: 'only test code, markdown and the lot file changed',
		arrange: () =>
			changedAfterWriter((root) => {
				drift.put({ root, file: 'test/helper.ts', content: ONE })
				drift.put({ root, file: 'src/notes.md', content: 'notes\n' })
				drift.put({ root, file: '.dialecte/lot.json', content: '{}\n' })
			}),
	},
	{
		title: 'a file a recorded generator run wrote',
		arrange: async () => {
			const made = await generatorWriterPackage({ files: { 'src/add.ts': ADD } })
			drift.put({ root: made.root, file: 'src/kind.ts', content: "export type Kind = 'one'\n" })
			await drift.endStation({ ...made, station: 'test-writer' })
			setInputs({ lot: made.lot, inputs: { x: 'two' } })
			const gate = await runGateIn({ cwd: made.root, argv: ['--fast'] })
			if (gate.exitCode !== 0) throw new Error(`the gate failed: ${gate.output}`)
			drift.put({ root: made.root, file: TEST_FILE, content: FAILING_TEST })
			return made.root
		},
	},
]

/** A lot whose running `station` changed production. */
async function openStationChange(station: string): Promise<string> {
	const made = await drift.redTakenLot()
	await drift.startStation({ ...made, station })
	drift.put({ root: made.root, file: 'src/add.ts', content: REORDERED_ADD })
	return made.root
}

const PACKAGE_B = '{"name":"b","type":"module"}\n'
const PACKAGE_FILES = {
	'packages/b/package.json': PACKAGE_B,
	'packages/b/src/twice.ts': ONE,
	'packages/c/package.json': 'not json\n',
	'packages/c/src/x.ts': ONE,
	'test/fixtures/pkg/package.json': PACKAGE_B,
	'test/fixtures/pkg/index.ts': ONE,
	'tools/run.ts': ONE,
}

const BY_PACKAGE = [
	{
		title: 'production of another package, its test file not',
		changed: { 'packages/b/src/twice.ts': TWO, 'packages/b/src/twice.test.ts': ONE },
		files: [fileLineOf('packages/b/src/twice.ts')],
	},
	{
		title: 'a manifest that is no JSON: its files, test files too, a sibling judged as usual',
		changed: {
			'packages/c/src/x.test.ts': ONE,
			'packages/c/notes.md': 'notes\n',
			'packages/b/src/twice.test.ts': ONE,
		},
		files: [fileLineOf('packages/c/src/x.test.ts')],
	},
	{
		title: 'a file at the top outside every package',
		changed: { 'tools/run.ts': TWO },
		files: [fileLineOf('tools/run.ts')],
	},
]

describe(
	'tdd red: production changed after the last edit station',
	{
		timeout: LOT_TDD_SCENARIO_TIMEOUT,
	},
	() => {
		it.each(WHOLE_REFUSALS)('$title → the whole refusal', async ({ change, files }) => {
			const { root, lot } = await drift.writerEndedLot({ files: BASE_FILES })
			const end = drift.lastEndOf(lot)
			change(root)

			const answer = await drift.redIn({ root })

			expect({ exitCode: answer.exitCode, output: answer.output }).toEqual({
				exitCode: 2,
				output: refusalOf({ end, files }),
			})
		})

		it.each(DRIFTED)('$title → refused, naming it', async ({ arrange, files }) => {
			const root = await arrange()

			const answer = await drift.redIn({ root })

			expect(drift.driftAnswerOf(answer)).toEqual({ exitCode: 2, files, marked: [] })
		})

		it.each(KEPT)('$title → taken, no line', async ({ arrange }) => {
			const root = await arrange()

			const answer = await drift.redIn({ root })

			expect(drift.driftAnswerOf(answer)).toEqual({ exitCode: 0, files: [], marked: [] })
		})

		it.each(BY_PACKAGE)('$title', async ({ changed, files }) => {
			const { root } = await drift.writerEndedLot({ files: PACKAGE_FILES })
			for (const [file, content] of Object.entries(changed)) drift.put({ root, file, content })

			const answer = await drift.redIn({ root })

			expect(drift.driftAnswerOf(answer)).toEqual({ exitCode: 2, files, marked: [] })
		})

		it('a package under a fixtures folder is test code → taken, no line', async () => {
			const { root } = await drift.writerEndedLot({ files: PACKAGE_FILES })
			drift.put({ root, file: 'test/fixtures/pkg/index.ts', content: TWO })

			const answer = await drift.redIn({ root })

			expect(drift.driftAnswerOf(answer)).toEqual({ exitCode: 0, files: [], marked: [] })
		})
	},
)
