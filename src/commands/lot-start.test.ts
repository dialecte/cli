/** `lot start <brief.json>` on a real temporary repository: the lot folder, the worktree, the link, the output, the options. */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readlinkSync } from 'node:fs'
import { join } from 'node:path'

import { PLAN_TEXT } from '../../test/brief-workspace.constants.ts'
import { briefWith, nameBaseBranch, writeBriefFile } from '../../test/brief-workspace.ts'
import {
	expectedOwnHookEntries,
	ownCommitLinesOf,
	ownHookEntriesOf,
	refusingSecondCommand,
} from '../../test/landing-repository.ts'
import {
	createdBy,
	createStartWorkspace,
	manualLineOf,
	recordOf,
	withJson,
	withLines,
} from '../../test/lot-start-workspace.ts'
import {
	BRIEF_BRANCH,
	BRIEF_BASE,
	INJECTED_SYMLINK_MESSAGE,
	LOT_NAME,
	START_NOW,
	START_USAGE,
} from '../../test/lot-start.constants.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { NO_BASE_BRANCH_FOUND } from '../lib/gate/gate-base.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import {
	OWN_COMMIT_HOOK_FILE,
	OWN_COMMIT_HOOK_SCRIPT,
	OWN_COMMIT_NOTES,
} from '../lib/landing/own-commits.constants.ts'
import { readCliVersion } from '../lib/read-cli-version.ts'
import { SCENARIOS } from '../lib/store/scenarios.constants.ts'
import { startLot } from './lot-start.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StartWorkspace } from '../../test/lot-start-workspace.types.ts'
import type { StartSeams } from './lot-start.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

function sha256Of(text: string): string {
	return createHash('sha256').update(text).digest('hex')
}

/** What a start of the default brief leaves, found from the workspace. */
type StartContext = {
	start: StartWorkspace
	briefText: string
	lotFolder: string
	worktree: string
}

function contextOf(start: StartWorkspace): StartContext {
	return {
		start,
		briefText: readFileSync(start.workspace.briefPath, 'utf8'),
		lotFolder: join(start.store, LOT_NAME),
		worktree: join(start.worktreesFolder, LOT_NAME),
	}
}

type LayoutRow = {
	title: string
	read: (context: StartContext) => unknown
	expected: (context: StartContext) => unknown
}

const LAYOUT_ROWS: LayoutRow[] = [
	{
		title: 'brief.json holds the bytes of the brief as given',
		read: (context) => readFileSync(join(context.lotFolder, 'brief.json'), 'utf8'),
		expected: (context) => context.briefText,
	},
	{
		title: 'plan.md holds the bytes of the plan',
		read: (context) => readFileSync(join(context.lotFolder, 'plan.md'), 'utf8'),
		expected: () => PLAN_TEXT,
	},
	{
		title: 'transition 000001 is working at step 0 of 1, cause start by engine (D4)',
		read: (context) => recordOf({ folder: context.lotFolder, name: 'transitions/000001.json' }),
		expected: () => ({
			seq: 1,
			at: START_NOW.toISOString(),
			lot: LOT_NAME,
			state: 'working',
			position: { step: 0, of: 1, station: null, round: null },
			cause: { kind: 'start', by: 'engine', reason: 'lot started' },
			question: null,
			simulated: false,
		}),
	},
	{
		title: 'identity.json holds the fields of D3 with real paths and both hashes',
		read: (context) => recordOf({ folder: context.lotFolder, name: 'identity.json' }),
		expected: (context) => ({
			schema: 1,
			name: LOT_NAME,
			index: '0001',
			repository: context.start.repository,
			store: context.start.store,
			worktree: context.worktree,
			branch: BRIEF_BRANCH,
			base: { ref: BRIEF_BASE, commit: context.start.workspace.commit, branch: 'main' },
			feature: 'dataflow-subscribe',
			effort: { level: 'medium', source: 'risk' },
			simulated: false,
			scenario: null,
			cli: readCliVersion(),
			judge: expect.any(Object),
			briefHash: sha256Of(context.briefText),
			planHash: sha256Of(PLAN_TEXT),
			created: START_NOW.toISOString(),
		}),
	},
	{
		title: 'the numbered worktree is on the new branch',
		read: (context) => git({ root: context.worktree, args: ['branch', '--show-current'] }).trim(),
		expected: () => BRIEF_BRANCH,
	},
	{
		title: 'the numbered worktree is at the base commit',
		read: (context) => git({ root: context.worktree, args: ['rev-parse', 'HEAD'] }).trim(),
		expected: (context) => context.start.workspace.commit,
	},
	{
		title: '.dialecte/lot is a symbolic link with an absolute target: the lot folder',
		read: (context) => readlinkSync(join(context.worktree, '.dialecte', 'lot')),
		expected: (context) => context.lotFolder,
	},
	{
		title: 'the store list holds one line: the store',
		read: (context) => createdBy(context.start).storeList,
		expected: (context) => `${context.start.store}\n`,
	},
	{
		title: 'one index is claimed',
		read: (context) => createdBy(context.start).claims,
		expected: () => ['0001'],
	},
]

describe('lot start, a real start', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const row of LAYOUT_ROWS)
		it(`exit 0, then ${row.title}`, () => {
			const start = createStartWorkspace()
			const context = contextOf(start)

			expect(
				runLot({ cwd: start.cwd, argv: ['start', start.workspace.briefPath], now: START_NOW }),
			).toMatchObject({ exitCode: 0 })
			expect(row.read(context)).toEqual(row.expected(context))
		})

	it('--json names the full name, the folder, the worktree, runner manual and the manual next (D18)', () => {
		const start = createStartWorkspace()
		const context = contextOf(start)

		expect(
			withJson(
				runLot({
					cwd: start.cwd,
					argv: ['start', start.workspace.briefPath, '--json'],
					now: START_NOW,
				}),
			),
		).toMatchObject({
			exitCode: 0,
			json: {
				lot: LOT_NAME,
				folder: context.lotFolder,
				worktree: context.worktree,
				runner: 'manual',
				next: manualLineOf(LOT_NAME),
			},
		})
	})

	it('the text form names the full name, the folder, the worktree, runner: manual and next: <the manual line>', () => {
		const start = createStartWorkspace()
		const context = contextOf(start)

		expect(
			withLines(
				runLot({ cwd: start.cwd, argv: ['start', start.workspace.briefPath], now: START_NOW }),
			),
		).toMatchObject({
			exitCode: 0,
			lines: expect.arrayContaining([
				expect.stringContaining(LOT_NAME),
				expect.stringContaining(context.lotFolder),
				expect.stringContaining(context.worktree),
				'runner: manual',
				`next: ${manualLineOf(LOT_NAME)}`,
			]),
		})
	})
})

/** A refusal of a config write that is no lock. */
const CONFIG_REFUSAL = 'error: the configuration refused this write'

/** What a recorded start leaves of its own-commit record: the record, the script, the repository's hook entries. */
function recordingOf(start: StartWorkspace): {
	record: string[] | undefined
	script: string | undefined
	entries: string[]
} {
	const lotFolder = join(start.store, LOT_NAME)
	const script = join(lotFolder, OWN_COMMIT_HOOK_FILE)
	return {
		record: ownCommitLinesOf({ lotFolder }),
		script: existsSync(script) ? readFileSync(script, 'utf8') : undefined,
		entries: ownHookEntriesOf({ root: start.repository }),
	}
}

/** `lot start <brief> --json` with `seams`: the exit code and the JSON. */
function startJson(params: { start: StartWorkspace; seams?: StartSeams }) {
	return withJson(
		startLot({
			cwd: params.start.cwd,
			argv: [params.start.workspace.briefPath, '--json'],
			now: START_NOW,
			...(params.seams !== undefined && { seams: params.seams }),
		}),
	)
}

/** The note of a start on a git older than the floor of hooks in git's configuration. */
const OLDER_GIT_NOTE = fillMessage({
	template: OWN_COMMIT_NOTES.olderGit,
	values: { version: '2.53.0' },
})

/** A version line git never prints. */
const UNREADABLE_LINE = 'git: no version here'

describe('lot start, its own commits recorded', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('T1: a start → the record, the hook script and the three config hooks exist', () => {
		const start = createStartWorkspace()

		expect(
			runLot({ cwd: start.cwd, argv: ['start', start.workspace.briefPath], now: START_NOW }),
		).toMatchObject({ exitCode: 0 })
		expect(recordingOf(start)).toEqual({
			record: [],
			script: OWN_COMMIT_HOOK_SCRIPT,
			entries: expectedOwnHookEntries(),
		})
	})

	it('F1: git 2.53.0 → started, exit 0, one note naming 2.53.0 and 2.54.0; no record, no script, no hook entry', () => {
		const start = createStartWorkspace()
		const started = startJson({
			start,
			seams: {
				readGitVersion: function olderGit() {
					return 'git version 2.53.0\n'
				},
			},
		})

		expect({ started, recording: recordingOf(start) }).toEqual({
			started: { exitCode: 0, json: expect.objectContaining({ notes: [OLDER_GIT_NOTE] }) },
			recording: { record: undefined, script: undefined, entries: [] },
		})
	})

	it('F2: git 2.54.0 → recorded, no note', () => {
		const start = createStartWorkspace()
		const started = startJson({
			start,
			seams: {
				readGitVersion: function floorGit() {
					return 'git version 2.54.0\n'
				},
			},
		})

		expect({ started, recording: recordingOf(start) }).toEqual({
			started: { exitCode: 0, json: expect.objectContaining({ notes: [] }) },
			recording: {
				record: [],
				script: OWN_COMMIT_HOOK_SCRIPT,
				entries: expectedOwnHookEntries(),
			},
		})
	})

	it('F2: a version line that does not read → unrecorded, the note naming the line', () => {
		const start = createStartWorkspace()
		const started = startJson({
			start,
			seams: {
				readGitVersion: function unreadable() {
					return `${UNREADABLE_LINE}\n`
				},
			},
		})

		expect({ started, recording: recordingOf(start) }).toEqual({
			started: {
				exitCode: 0,
				json: expect.objectContaining({
					notes: [
						fillMessage({
							template: OWN_COMMIT_NOTES.unreadableVersion,
							values: { line: UNREADABLE_LINE },
						}),
					],
				}),
			},
			recording: { record: undefined, script: undefined, entries: [] },
		})
	})

	it('K12b: the config refusing the second .command → started, exit 0, the config note in its notes', () => {
		const start = createStartWorkspace()

		expect(
			startJson({ start, seams: { writeGitConfig: refusingSecondCommand(CONFIG_REFUSAL) } }),
		).toEqual({
			exitCode: 0,
			json: expect.objectContaining({
				notes: [
					fillMessage({
						template: OWN_COMMIT_NOTES.configFailed,
						values: { reason: CONFIG_REFUSAL },
					}),
				],
			}),
		})
	})

	it('a refused link and git 2.53.0 → the link note first, then the recording note', () => {
		const start = createStartWorkspace()

		expect(
			startJson({
				start,
				seams: {
					symlink: function refuseLink() {
						throw new Error(INJECTED_SYMLINK_MESSAGE)
					},
					readGitVersion: function olderGit() {
						return 'git version 2.53.0\n'
					},
				},
			}),
		).toEqual({
			exitCode: 0,
			json: expect.objectContaining({
				notes: [expect.stringContaining(INJECTED_SYMLINK_MESSAGE), OLDER_GIT_NOTE],
			}),
		})
	})
})

type EffortRow = {
	title: string
	briefEffort?: string
	flags: string[]
	expected: { level: string; source: string }
}

const EFFORT_ROWS: EffortRow[] = [
	{
		title: '--effort high',
		flags: ['--effort', 'high'],
		expected: { level: 'high', source: 'flag' },
	},
	{
		title: 'the brief says low, no flag',
		briefEffort: 'low',
		flags: ['--by', 'person-a', '--reason', 'x'],
		expected: { level: 'low', source: 'brief' },
	},
	{
		title: 'the brief says low and --effort high: the flag wins',
		briefEffort: 'low',
		flags: ['--effort', 'high'],
		expected: { level: 'high', source: 'flag' },
	},
	{ title: 'neither', flags: [], expected: { level: 'medium', source: 'risk' } },
]

describe('lot start, the effort', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const row of EFFORT_ROWS)
		it(`${row.title} -> identity.effort ${row.expected.level} from ${row.expected.source}`, () => {
			const start = createStartWorkspace({ brief: briefWith({ effort: row.briefEffort }) })

			expect(
				runLot({
					cwd: start.cwd,
					argv: ['start', start.workspace.briefPath, ...row.flags],
					now: START_NOW,
				}),
			).toMatchObject({ exitCode: 0 })
			expect(
				recordOf({ folder: join(start.store, LOT_NAME), name: 'identity.json' }),
			).toMatchObject({
				effort: row.expected,
			})
		})
})

type OptionRow = { title: string; words: (briefPath: string) => string[] }

const OPTION_ROWS: OptionRow[] = [
	{ title: 'no positional', words: () => [] },
	{ title: 'two positionals', words: (briefPath) => [briefPath, `${briefPath}.more`] },
	{ title: 'an unknown option', words: (briefPath) => [briefPath, '--bogus'] },
	{ title: 'a bad --effort', words: (briefPath) => [briefPath, '--effort', 'extreme'] },
	{ title: '--effort without a value', words: (briefPath) => [briefPath, '--effort'] },
]

describe('lot start, the options (D8)', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('--simulate with an unknown scenario -> exit 2 naming every scenario, nothing created', () => {
		const start = createStartWorkspace()
		const result = runLot({
			cwd: start.cwd,
			argv: ['start', start.workspace.briefPath, '--simulate', 'x'],
			now: START_NOW,
		})

		expect({
			exitCode: result.exitCode,
			named: Object.keys(SCENARIOS).filter((name) => result.output.includes(name)),
			created: createdBy(start),
		}).toEqual({
			exitCode: 2,
			named: Object.keys(SCENARIOS),
			created: { claims: [], lots: [], worktrees: [], storeList: undefined },
		})
	})

	for (const row of OPTION_ROWS)
		it(`${row.title} -> exit 2 with the lot usage, nothing created`, () => {
			const start = createStartWorkspace()
			const argv = ['start', ...row.words(start.workspace.briefPath)]

			expect(runLot({ cwd: start.cwd, argv, now: START_NOW })).toMatchObject({
				exitCode: 2,
				output: expect.stringContaining(START_USAGE),
			})
			expect(runLot({ cwd: start.cwd, argv, now: START_NOW }).output).toBe(renderLotUsage())
			expect(createdBy(start)).toEqual({
				claims: [],
				lots: [],
				worktrees: [],
				storeList: undefined,
			})
		})
})

type PrintedRow = { title: string; flags: string[]; lots: string[] }

const PRINTED_ROWS: PrintedRow[] = [
	{ title: 'a start on main', flags: [], lots: [LOT_NAME] },
	{ title: 'its dry run, which writes nothing', flags: ['--dry-run'], lots: [] },
]

type RecordedRow = {
	title: string
	/** Prepares the workspace; the base the brief names. */
	baseOf: (start: StartWorkspace) => string
	branch: string
}

const RECORDED_ROWS: RecordedRow[] = [
	{
		title: 'the main checkout names trunk',
		baseOf: function namingTrunk(start) {
			nameBaseBranch({ root: start.repository, branch: 'trunk' })
			return BRIEF_BASE
		},
		branch: 'trunk',
	},
	{
		title: 'the brief names a commit as its base',
		baseOf: (start) => start.workspace.commit,
		branch: 'main',
	},
]

/** What `run` answers; what it threw, for the assertion to show, when it throws. */
function asserted<Answer>(run: () => Answer): Answer | { threw: string } {
	try {
		return run()
	} catch (error) {
		return { threw: String(error) }
	}
}

type UnreadRow = { title: string; text: string; problem: string }

const UNREAD_ROWS: UnreadRow[] = [
	{
		title: "the main checkout's package.json is not JSON",
		text: '{',
		problem: 'it is not JSON',
	},
	{
		title: "the main checkout's package.json is a list",
		text: '[]',
		problem: 'it is no JSON object',
	},
]

describe('lot start, the branch the lot lands on', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(PRINTED_ROWS)('$title -> prints lands on: main', ({ flags, lots }) => {
		const start = createStartWorkspace()

		const started = withLines(
			runLot({
				cwd: start.cwd,
				argv: ['start', start.workspace.briefPath, ...flags],
				now: START_NOW,
			}),
		)

		expect({ ...started, lots: createdBy(start).lots }).toEqual({
			exitCode: 0,
			lines: expect.arrayContaining(['lands on: main']),
			lots,
		})
	})

	it.each(RECORDED_ROWS)(
		'$title -> the recorded base holds the branch $branch beside its ref and commit',
		({ baseOf, branch }) => {
			const start = createStartWorkspace()
			const base = baseOf(start)
			writeBriefFile({ workspace: start.workspace, brief: briefWith({ base }) })

			const started = withLines(
				runLot({ cwd: start.cwd, argv: ['start', start.workspace.briefPath], now: START_NOW }),
			)

			expect(started).toEqual({
				exitCode: 0,
				lines: expect.arrayContaining([`lands on: ${branch}`]),
			})
			expect(
				recordOf({ folder: join(start.store, LOT_NAME), name: 'identity.json' }),
			).toHaveProperty('base', { ref: base, commit: start.workspace.commit, branch })
		},
	)

	it.each(UNREAD_ROWS)(
		'$title -> exit 2 refusing the base, nothing written',
		({ text, problem }) => {
			const start = createStartWorkspace()
			writeFiles({ root: start.repository, files: { 'package.json': text } })
			const path = join(start.repository, 'package.json')

			const started = asserted(() =>
				withJson(
					runLot({
						cwd: start.cwd,
						argv: ['start', start.workspace.briefPath, '--json'],
						now: START_NOW,
					}),
				),
			)

			// the other checks that read the file refuse it too, each under its own field
			expect({ started, created: createdBy(start) }).toStrictEqual({
				started: {
					exitCode: 2,
					json: {
						refused: expect.arrayContaining([
							{
								field: 'base',
								rule: 'base',
								detail: `no branch to land on: ${path} cannot be read: ${problem}; fix it, then run the command again`,
							},
						]),
						next: null,
					},
				},
				created: { claims: [], lots: [], worktrees: [], storeList: undefined },
			})
		},
	)

	it('no branch to land on -> exit 2 refusing the base, nothing written', () => {
		const start = createStartWorkspace({ brief: briefWith({ base: 'trunk' }) })
		git({ root: start.repository, args: ['branch', '-m', 'main', 'trunk'] })

		const started = withJson(
			runLot({
				cwd: start.cwd,
				argv: ['start', start.workspace.briefPath, '--json'],
				now: START_NOW,
			}),
		)

		expect({ ...started, created: createdBy(start) }).toEqual({
			exitCode: 2,
			json: {
				refused: [
					{
						field: 'base',
						rule: 'base',
						detail: `no branch to land on: ${NO_BASE_BRANCH_FOUND}`,
					},
				],
				next: null,
			},
			created: { claims: [], lots: [], worktrees: [], storeList: undefined },
		})
	})
})
