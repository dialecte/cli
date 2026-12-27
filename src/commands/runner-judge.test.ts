/**
 * The readers a judgement is given: the shipped kinds, the judged file with its hash from one read or why it cannot
 * be judged, and the work tree of a folder. Then `runner judge` itself: its two streams and its exits.
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	git,
	initializeRepository,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { claimOf, shippedKindBytesOf } from '../factory/judgement/__tests__/judgement-kit.ts'
import { answerTextOf, messageTurnOf } from '../factory/judgement/__tests__/judgement-run-kit.ts'
import { fakeClaudeRowOf } from '../factory/runner/__tests__/fake-agent-row.ts'
import { shortStateHome } from '../factory/runner/__tests__/relay-kit.ts'
import { vocabularyFixtureOf } from '../factory/runner/__tests__/station-kit.ts'
import { RUN_BUDGET } from '../factory/runner/run-budget.constants.ts'
import { JSON_RPC_RATE_LIMITED } from '../factory/runner/runner.constants.ts'
import { runnerFaultsOf } from './__tests__/runner-verb-case.ts'
import { printedRunOf } from './__tests__/runner-verb-print.ts'
import { defaultRunnerDeps } from './runner-deps.ts'
import { judgementDepsOf } from './runner-judge-deps.ts'

import { describe, expect, it, onTestFinished } from 'vitest'

import type { JudgementDeps } from '../factory/judgement/judgement.types.ts'
import type { FakeTurn } from '../factory/runner/__tests__/fake-acp-script.types.ts'

const SHIPPED = join(import.meta.dirname, '..', '..', 'kinds', 'design-facts.md')

/** What `read` answers on the deps of a call from `cwd`, or the throw as text. */
function readOf<Value>(params: { cwd: string; read(deps: JudgementDeps): Value }): Value | string {
	const { cwd, read } = params
	try {
		const deps = defaultRunnerDeps({ env: process.env, cwd, out: () => undefined })
		return read(judgementDepsOf({ cwd, deps }))
	} catch (error) {
		return String(error)
	}
}

function folderOf(): string {
	return realpathSync.native(temporaryFolder('dialecte-judge-'))
}

describe('judgementDepsOf: the deps of a call -> kept, with the shipped kinds', () => {
	it('the values of the call, unchanged', () => {
		const cwd = folderOf()
		const base = defaultRunnerDeps({ env: process.env, cwd, out: () => undefined })

		const read = readOf({
			cwd,
			read: () => judgementDepsOf({ cwd, deps: base }),
		})

		expect(read).toMatchObject({
			vocabulary: base.vocabulary,
			rows: base.rows,
			bounds: base.bounds,
			stateHome: base.stateHome,
			onInterrupt: base.onInterrupt,
			interrupted: base.interrupted,
		})
	})

	it('the kind names and the bytes of the shipped kind', () => {
		const read = readOf({
			cwd: folderOf(),
			read: (deps) => ({
				names: deps.kindNames(),
				bytes: deps.kindFile({ name: 'design-facts' })?.toString('utf8'),
			}),
		})

		expect(read).toEqual({ names: ['design-facts'], bytes: readFileSync(SHIPPED, 'utf8') })
	})

	it.each(['nope', '../README', '../kinds/design-facts', ''])(
		'the kind name %j -> no bytes',
		(name) => {
			const read = readOf({
				cwd: folderOf(),
				read: (deps) => ({ bytes: deps.kindFile({ name }) }),
			})

			expect(read).toEqual({ bytes: undefined })
		},
	)
})

describe('judgementDepsOf: a judged file -> its text and hash, or why it cannot be judged', () => {
	it.each<{ name: string; file: string }>([
		{ name: 'named from the current folder', file: 'plans/DESIGN-A.md' },
		{ name: 'named by its full path', file: '' },
	])('$name', ({ file }) => {
		const cwd = folderOf()
		writeFiles({ root: cwd, files: { 'plans/DESIGN-A.md': 'one\ntwo é\n' } })

		const read = readOf({
			cwd,
			read: (deps) => deps.subjectOf({ file: file || join(cwd, 'plans/DESIGN-A.md') }),
		})

		expect(read).toEqual({
			name: 'DESIGN-A.md',
			hash: createHash('sha256').update('one\ntwo é\n').digest('hex'),
			text: 'one\ntwo é\n',
		})
	})

	it.each<{ name: string; arrange(path: string): void; why: string }>([
		{ name: 'no such file', arrange: () => undefined, why: 'it cannot be read' },
		{ name: 'a folder', arrange: (path) => void mkdirSync(path), why: 'it cannot be read' },
		{ name: 'an empty file', arrange: (path) => writeFileSync(path, ''), why: 'it is empty' },
		{
			name: 'a zero byte',
			arrange: (path) => writeFileSync(path, 'a\0b'),
			why: 'it is not a text file',
		},
		{
			name: 'bytes that are no UTF-8',
			arrange: (path) => writeFileSync(path, Buffer.from([0x61, 0xff, 0xfe])),
			why: 'it is not a text file',
		},
		{
			name: '400 001 bytes',
			arrange: (path) => writeFileSync(path, Buffer.alloc(400_001, 'a')),
			why: 'it is over 400000 bytes',
		},
	])('$name -> refused', ({ arrange, why }) => {
		const cwd = folderOf()
		arrange(join(cwd, 'A.md'))

		expect(readOf({ cwd, read: (deps) => deps.subjectOf({ file: 'A.md' }) })).toEqual({ why })
	})

	it('400 000 bytes -> read', () => {
		const cwd = folderOf()
		writeFileSync(join(cwd, 'A.md'), Buffer.alloc(400_000, 'a'))

		expect(readOf({ cwd, read: (deps) => deps.subjectOf({ file: 'A.md' }) })).toMatchObject({
			name: 'A.md',
		})
	})
})

describe(
	'judgementDepsOf: a folder -> its work tree, head and local changes',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each<{ name: string; files: Readonly<Record<string, string>>; changed: boolean }>([
			{ name: 'a clean tree', files: {}, changed: false },
			{ name: 'a file not yet added', files: { 'src/new.ts': 'x\n' }, changed: true },
			{ name: 'a tracked file modified', files: { 'README.md': 'changed\n' }, changed: true },
		])('$name, asked from a folder inside it', ({ files, changed }) => {
			const root = realpathSync.native(
				initializeRepository({ root: join(folderOf(), 'repository') }),
			)
			mkdirSync(join(root, 'src'))
			writeFiles({ root, files })
			const head = git({ root, args: ['rev-parse', 'HEAD'] }).trim()

			const read = readOf({ cwd: root, read: (deps) => deps.treeOf({ cwd: join(root, 'src') }) })

			expect(read).toEqual({ root, head, changed })
		})

		it('a folder in no work tree -> undefined', () => {
			const cwd = folderOf()

			expect(readOf({ cwd, read: (deps) => ({ tree: deps.treeOf({ cwd }) }) })).toEqual({
				tree: undefined,
			})
		})
	},
)

const JUDGED = 'first\nsecond\nthird\n'
const HOLDS = claimOf({ claim: 'a is so', at: 'src/ended.ts:2' })
const DIFFERS = claimOf({
	line: 2,
	claim: 'b is so',
	result: 'differs',
	at: 'src/ended.ts:1',
	note: 'it is not',
})
const SOUND_TURN = messageTurnOf({ text: answerTextOf([HOLDS, DIFFERS]) })
const NO_JSON_TURN = messageTurnOf({ text: 'All of it holds.' })
const LIMITED_TURN: FakeTurn = {
	steps: [],
	end: { kind: 'error', code: JSON_RPC_RATE_LIMITED, message: 'no' },
}
const STARTED =
	'runner: judgement design-facts started, session session-claude on claude-agent-acp@1.2.3 (tier standard, model sonnet)\n'

/** A committed repository holding the judged file, and `runner` run in it on the fake agent. */
function judgeCaseOf(turns: readonly FakeTurn[]) {
	const root = realpathSync.native(
		initializeRepository({
			root: join(folderOf(), 'repository'),
			files: { 'DESIGN-A.md': JUDGED, 'src/ended.ts': 'one\ntwo\nthree\n' },
		}),
	)
	const head = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
	const home = shortStateHome()
	const fake = fakeClaudeRowOf({ script: { turns: [...turns] } })
	onTestFinished(function removeAgent() {
		fake.dispose()
		home.dispose()
	})
	function run(params: { argv: string[]; cwd?: string }) {
		const { argv, cwd = root } = params
		const env = { ...process.env, ...home.env, DIALECTE_RUNNER_AGENT: undefined }
		const base = defaultRunnerDeps({ env, cwd, out: () => undefined })
		const deps = {
			...base,
			vocabulary: vocabularyFixtureOf(),
			tiersAt: () => vocabularyFixtureOf().tiers,
			findExecutable: ({ word }: { word: string }) => word,
			rows: { acp: [fake.row], print: [] },
			bounds: { stallMs: 5_000, budget: RUN_BUDGET },
			onInterrupt: () => () => undefined,
			interrupted: () => false,
		}
		return printedRunOf({ argv, cwd, env, deps })
	}
	return { run, root, head, fake }
}

describe.skipIf(process.platform === 'win32')(
	'runner judge: an answer -> the output on standard output, the started line on standard error, exit 0',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it('claims that differ included', async () => {
			const { run, root, head } = judgeCaseOf([SOUND_TURN])
			const fileHash = createHash('sha256').update(JUDGED).digest('hex')
			const kindHash = createHash('sha256')
				.update(shippedKindBytesOf({ name: 'design-facts' }) ?? '')
				.digest('hex')

			const shown = await run({ argv: ['judge', 'design-facts', 'DESIGN-A.md'] })

			expect({ ...shown, stdout: shown.stdout.replace(/[\d.]+ s\n$/u, 'N s\n') }).toEqual({
				exitCode: 0,
				stderr: STARTED,
				stdout: [
					`Facts of DESIGN-A.md (${fileHash}), read against ${root} at ${head.slice(0, 12)}`,
					'2 claims: 1 hold, 0 absent as said, 1 differ, 0 not found, 0 unproven',
					'',
					'- line 2, differs: b is so: it is not (src/ended.ts:1)',
					'',
					'A check of facts, not a review: it approves nothing.',
					`Checked by design-facts (${kindHash.slice(0, 12)}): tier standard, model model-s, tokens 100 (exact), N s`,
					'',
				].join('\n'),
			})
		})

		it('with --json -> one object on standard output', async () => {
			const { run } = judgeCaseOf([SOUND_TURN])

			const shown = await run({ argv: ['judge', 'design-facts', 'DESIGN-A.md', '--json'] })

			expect({
				exitCode: shown.exitCode,
				stderr: shown.stderr,
				faults: runnerFaultsOf(shown.stdout),
			}).toEqual({ exitCode: 0, stderr: STARTED, faults: [] })
			expect(JSON.parse(shown.stdout)).toMatchObject({ kind: 'judgement', state: 'answered' })
		})
	},
)

describe.skipIf(process.platform === 'win32')(
	'runner judge: no answer -> exit 1, still on standard output',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each<{ name: string; turns: readonly FakeTurn[]; flags: string[]; said: string }>([
			{
				name: 'two answers of a wrong form',
				turns: [NO_JSON_TURN, NO_JSON_TURN],
				flags: [],
				said: '\nNo answer: the answer holds no JSON that can be read: end with one fenced json block\n',
			},
			{ name: 'a failed run', turns: [LIMITED_TURN], flags: [], said: '\nNo answer: ' },
			{
				name: 'two answers of a wrong form, with --json',
				turns: [NO_JSON_TURN, NO_JSON_TURN],
				flags: ['--json'],
				said: '"state": "invalid-answer"',
			},
			{
				name: 'a failed run, with --json',
				turns: [LIMITED_TURN],
				flags: ['--json'],
				said: '"state": "failed"',
			},
		])('$name', async ({ turns, flags, said }) => {
			const { run } = judgeCaseOf(turns)

			const shown = await run({ argv: ['judge', 'design-facts', 'DESIGN-A.md', ...flags] })

			expect(shown).toEqual({
				exitCode: 1,
				stderr: STARTED,
				stdout: expect.stringContaining(said),
			})
		})
	},
)

describe.skipIf(process.platform === 'win32')(
	'runner judge: a refusal before the start -> exit 2 on standard error, no agent started',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each<{ name: string; words: string[]; refusal: string; line: string }>([
			{
				name: 'a file that is not there',
				words: ['design-facts', 'nope.md'],
				refusal: 'judgement-file-refused',
				line: 'the file nope.md cannot be judged: it cannot be read',
			},
			{
				name: 'an unknown kind',
				words: ['nope', 'DESIGN-A.md'],
				refusal: 'judgement-kind-unknown',
				line: 'there is no judgement kind nope: the kinds are design-facts',
			},
		])('$name, as text and with --json', async ({ words, refusal, line }) => {
			const { run, fake } = judgeCaseOf([SOUND_TURN])

			const text = await run({ argv: ['judge', ...words] })
			const json = await run({ argv: ['judge', ...words, '--json'] })

			expect(text).toEqual({ exitCode: 2, stdout: '', stderr: `runner: refused: ${line}\n` })
			expect({ ...json, stderr: runnerFaultsOf(json.stderr) }).toEqual({
				exitCode: 2,
				stdout: '',
				stderr: [],
			})
			expect(JSON.parse(json.stderr)).toEqual({ schema: 1, kind: 'refusal', refusal, line })
			expect(fake.log()).toEqual([])
		})

		it('a folder in no work tree', async () => {
			const { run, fake } = judgeCaseOf([SOUND_TURN])
			const cwd = folderOf()
			writeFileSync(join(cwd, 'A.md'), JUDGED)

			const shown = await run({ argv: ['judge', 'design-facts', 'A.md'], cwd })

			expect(shown).toEqual({
				exitCode: 2,
				stdout: '',
				stderr: `runner: refused: ${cwd} is in no git work tree: a judgement reads the code of one\n`,
			})
			expect(fake.log()).toEqual([])
		})
	},
)
