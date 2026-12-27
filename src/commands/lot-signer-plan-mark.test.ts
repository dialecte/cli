/**
 * R15: `plan mark done|superseded --by` through the person-or-orchestrator row of the signer policy (SGN-1 step 4): a
 * lot session, a station and an agent label are refused with no mark; a placeholder is refused; a person and the
 * orchestrator mark.
 */
import { realpathSync } from 'node:fs'
import { join } from 'node:path'

import {
	createCommandWorkspace,
	lotJson,
	personJson,
	writePlanWithBlock,
} from '../../test/plan-command-workspace.ts'
import { git, initializeRepository, temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readPlanMarks } from '../lib/plan/plan-marks.ts'
import { runPlan } from './plan.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CommandWorkspace } from '../../test/plan-command-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-11-17T10:00:00.000Z')
const QUIET = { load: 1, cores: 12, available: 8 * 1024 ** 3, source: 'vm_stat' } as const

/** A mark's state, the entry it names, its options after `--by`, and how the line writes them. */
type Mark = { id: string; state: string; rest: string[]; tail: string }

const DONE: Mark = { id: 'P', state: 'done', rest: [], tail: '' }
const DONE_SPACED: Mark = {
	id: 'P',
	state: 'done',
	rest: ['--reason', 'late fixes checked'],
	tail: " --reason 'late fixes checked'",
}
const SUPERSEDED: Mark = {
	id: 'A',
	state: 'superseded',
	rest: ['--reason', "person's late fixes checked", '--replaced-by', 'A2'],
	tail: " --reason 'person'\\''s late fixes checked' --replaced-by A2",
}

/** Where a plan file lies in its repository, and its repositories as the plan names them. */
type Plan = { file: string; repositories: Record<string, string> }

const AT_ROOT: Plan = { file: 'plan.md', repositories: { cli: '../cli' } }
const IN_SUBFOLDER: Plan = { file: 'later plans/plan.md', repositories: { cli: '../../cli' } }

type Expected = { main: string; cwd: string }

type Row = {
	title: string
	by: string
	mark: Mark
	plan: Plan
	/** Makes the plan's folder a repository, or leaves it outside git. */
	arrange: (planFolder: string) => void
	cwdOf: (workspace: CommandWorkspace) => string
	exitCode: number
	output: (expected: Expected) => string
	marks: { id: string; by: string }[]
	/** The words typed after `plan`; the plan file first when left out. */
	argvOf?: (params: { by: string; mark: Mark }) => string[]
}

function planFirst({ by, mark }: { by: string; mark: Mark }): string[] {
	return ['mark', 'plan.md', mark.id, mark.state, '--by', by, ...mark.rest]
}

function planAfterOptions({ by, mark }: { by: string; mark: Mark }): string[] {
	return ['mark', '--by', by, ...mark.rest, '--', 'plan.md', mark.id, mark.state]
}

function inRepository(planFolder: string): void {
	initializeRepository({ root: planFolder })
}

function outsideGit(): void {}

function fromRealPlanFolder(workspace: CommandWorkspace): string {
	return realpathSync(workspace.planFolder)
}

function fromMain(workspace: CommandWorkspace): string {
	return workspace.planFolder
}

function fromSubfolder(workspace: CommandWorkspace): string {
	return join(workspace.planFolder, 'later plans')
}

/** A linked worktree of the plan's repository. */
function fromOtherWorktree(workspace: CommandWorkspace): string {
	const path = join(temporaryFolder('signer-other-'), 'other')
	git({ root: workspace.planFolder, args: ['worktree', 'add', '-q', '-b', 'other', path] })
	return realpathSync(path)
}

/** The refusal of a lot session, a station or an agent label, its line naming the plan as `planOf` writes it. */
function sessionOf(params: { by: string; mark: Mark; planOf?: (cwd: string) => string }) {
	const { by, mark, planOf = () => 'plan.md' } = params
	return function refusal({ main, cwd }: Expected): string {
		return `plan mark: refused: --by ${by} is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout: cd ${main} && npx --no-install dialecte plan mark ${planOf(cwd)} ${mark.id} ${mark.state} --by <person>${mark.tail}`
	}
}

function placeholderOutput(): string {
	return 'plan mark: refused: --by <your name> is a placeholder, not a name: sign with your own name'
}

/** A refused mark. */
function refused(params: { title: string; by: string; mark: Mark; cwdOf?: Row['cwdOf'] }): Row {
	const { cwdOf = fromMain, ...row } = params
	return {
		...row,
		plan: AT_ROOT,
		arrange: inRepository,
		cwdOf,
		exitCode: 2,
		output: sessionOf({ by: row.by, mark: row.mark }),
		marks: [],
	}
}

/** A recorded mark. */
function marked(params: { title: string; by: string; mark: Mark; detail: string }): Row {
	const { detail, ...row } = params
	return {
		...row,
		plan: AT_ROOT,
		arrange: inRepository,
		cwdOf: fromMain,
		exitCode: 0,
		output: () => `plan mark: ${row.mark.id} ${row.mark.state} - recorded (${detail})`,
		marks: [{ id: row.mark.id, by: row.by }],
	}
}

const ROWS: Row[] = [
	refused({ title: 'done by lot-session', by: 'lot-session', mark: DONE }),
	refused({ title: 'done by implementer', by: 'implementer', mark: DONE_SPACED }),
	refused({ title: 'superseded by claude', by: 'claude', mark: SUPERSEDED }),
	refused({ title: 'done by independent-reviewer', by: 'independent-reviewer', mark: DONE }),
	{
		...refused({
			title: 'superseded by test-writer from another worktree',
			by: 'test-writer',
			mark: SUPERSEDED,
			cwdOf: fromOtherWorktree,
		}),
		// the plan typed there is the other worktree's copy, outside the main checkout: named by its absolute path
		output: sessionOf({
			by: 'test-writer',
			mark: SUPERSEDED,
			planOf: (cwd) => join(cwd, 'plan.md'),
		}),
	},
	{
		...refused({
			title: 'done by claude on a plan in a subfolder, from that folder',
			by: 'claude',
			mark: DONE,
			cwdOf: fromSubfolder,
		}),
		plan: IN_SUBFOLDER,
		output: sessionOf({ by: 'claude', mark: DONE, planOf: () => "'later plans/plan.md'" }),
	},
	{
		...refused({
			title: 'done by claude on a plan in a subfolder typed after --, from that folder',
			by: 'claude',
			mark: DONE,
			cwdOf: fromSubfolder,
		}),
		plan: IN_SUBFOLDER,
		argvOf: planAfterOptions,
		output: ({ main }) =>
			`plan mark: refused: --by claude is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout: cd ${main} && npx --no-install dialecte plan mark --by <person> -- 'later plans/plan.md' P done`,
	},
	{
		...refused({
			title: 'done by claude outside any git repository',
			by: 'claude',
			mark: DONE,
			cwdOf: fromRealPlanFolder,
		}),
		arrange: outsideGit,
		output: ({ cwd }) =>
			`plan mark: refused: --by claude is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout: npx --no-install dialecte plan mark ${join(cwd, 'plan.md')} P done --by <person>`,
	},
	{
		...refused({ title: 'done by a placeholder', by: '<your name>', mark: DONE }),
		output: placeholderOutput,
	},
	marked({ title: 'done by a person', by: 'michelguerin', mark: DONE, detail: 'by michelguerin' }),
	marked({
		title: 'superseded by the orchestrator',
		by: 'orchestrator',
		mark: SUPERSEDED,
		detail: 'by orchestrator, replaced by A2',
	}),
]

describe('plan mark --by is a person or the orchestrator', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$title', (row) => {
		const { by, mark, plan, arrange, cwdOf, exitCode, output, marks, argvOf = planFirst } = row
		const workspace = createCommandWorkspace()
		const planPath = writePlanWithBlock({
			workspace,
			lots: [personJson('P'), lotJson('A'), lotJson('A2')],
			repositories: plan.repositories,
			name: plan.file,
		})
		arrange(workspace.planFolder)
		const location = { environment: { XDG_STATE_HOME: workspace.state } }
		const main = realpathSync(workspace.planFolder)

		const cwd = cwdOf(workspace)

		const result = runPlan({
			cwd,
			argv: argvOf({ by, mark }),
			seams: {
				machine: QUIET,
				check: { isAlive: () => false, startTimeOf: () => undefined },
				state: location,
				now: NOW,
			},
		})

		expect({
			exitCode: result.exitCode,
			output: result.output,
			marks: readPlanMarks({ planPath, location }).map((line) => ({
				id: line.id,
				by: line.by,
			})),
		}).toEqual({ exitCode, output: output({ main, cwd }), marks })
	})
})
