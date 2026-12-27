/**
 * R13: `lot start --overlap-ok` and a start whose effort is below the class, through their person-or-orchestrator rows
 * of the signer policy (SGN-1 step 4): a lot session, a station and an agent label are refused and no lot is started; a
 * placeholder is refused; a person and the orchestrator start the lot.
 */
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	readFileSync,
	realpathSync,
	writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { writeStoreLot } from '../../test/brief-workspace.ts'
import { createRiskWorkspace } from '../../test/lot-start-risk-workspace.ts'
import { DECLARED_SCOPE, DECLARING_PACKAGE_JSON } from '../../test/lot-start-risk.constants.ts'
import { createdBy, createStartWorkspace, entriesOf } from '../../test/lot-start-workspace.ts'
import { START_NOW } from '../../test/lot-start.constants.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readLotOverlaps } from '../lib/store/lot-overlaps.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StartWorkspace } from '../../test/lot-start-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The open lot the brief's scope meets. */
const OTHER_LOT = '0009-repo-sub'

/** A reason and the one shell word the refusal's line writes it as. */
type Reason = { value: string; quoted: string }

const SPACED: Reason = { value: 'late fixes checked', quoted: "'late fixes checked'" }
const APOSTROPHE: Reason = {
	value: "person's late fixes checked",
	quoted: "'person'\\''s late fixes checked'",
}

type Expected = { main: string; brief: string }

/** The brief as the start is given it, and as the refusal's line writes it. */
type Brief = { typed: string; printed: string }

type Row = {
	title: string
	by: string
	reason: Reason
	flags: string[]
	startOf: () => StartWorkspace
	briefOf: (start: StartWorkspace) => Brief
	cwdOf: (start: StartWorkspace) => string
	exitCode: number
	output: (expected: Expected) => unknown
	lots: number
	signers: string[]
}

/** A workspace whose store holds the open lot the brief meets. */
function overlapped(): StartWorkspace {
	const start = createStartWorkspace()
	writeStoreLot({
		workspace: start.workspace,
		name: OTHER_LOT,
		scope: ['src/dataflow/subscribe.ts'],
	})
	return start
}

/** A workspace whose brief's scope is high risk. */
function highClass(): StartWorkspace {
	return createRiskWorkspace({ packageJson: DECLARING_PACKAGE_JSON, scope: DECLARED_SCOPE })
}

/** A workspace of a high class whose brief itself asks for a low effort. */
function lowByBrief(): StartWorkspace {
	return createRiskWorkspace({
		packageJson: DECLARING_PACKAGE_JSON,
		scope: DECLARED_SCOPE,
		effort: 'low',
	})
}

/** The workspace's brief, typed absolute: it lies outside the main checkout, so it is printed absolute. */
function outsideBrief(start: StartWorkspace): Brief {
	const path = realpathSync(start.workspace.briefPath)
	return { typed: path, printed: path }
}

/** A copy of the brief in a subfolder of the main checkout, typed from that folder. */
function briefInSubfolder(start: StartWorkspace): Brief {
	const folder = join(start.repository, 'later plans')
	mkdirSync(folder)
	const brief = JSON.parse(readFileSync(start.workspace.briefPath, 'utf8')) as Record<
		string,
		unknown
	>
	writeFileSync(join(folder, 'brief.json'), JSON.stringify({ ...brief, repository: '..' }))
	copyFileSync(join(start.workspace.briefFolder, 'plan.md'), join(folder, 'plan.md'))
	return { typed: 'brief.json', printed: "'later plans/brief.json'" }
}

function fromSubfolder(start: StartWorkspace): string {
	return join(start.repository, 'later plans')
}

function fromMain(start: StartWorkspace): string {
	return start.repository
}

/** A linked worktree of the brief's repository. */
function fromOtherWorktree(start: StartWorkspace): string {
	const path = join(temporaryFolder('signer-other-'), 'other')
	git({ root: start.repository, args: ['worktree', 'add', '-q', '-b', 'other', path] })
	return realpathSync(path)
}

/** The refusal of a lot session, a station or an agent label, its line holding `flags`. */
function sessionOf(params: { by: string; flags: string; reason?: Reason }) {
	const { by, flags, reason = SPACED } = params
	return function refusal({ main, brief }: Expected): string {
		return `lot start: refused: --by ${by} is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout: cd ${main} && npx --no-install dialecte lot start ${brief} ${flags}--by <person> --reason ${reason.quoted}`
	}
}

function placeholderOutput(): string {
	return 'lot start: refused: --by <your name> is a placeholder, not a name: sign with your own name'
}

type Refused = { by: string; reason?: Reason; cwdOf?: Row['cwdOf'] }

/** A refused `--overlap-ok` start: only the other lot stays. */
function overlapRefused(params: Refused & { title: string }): Row {
	const { reason = SPACED, cwdOf = fromMain, ...row } = params
	return {
		...row,
		reason,
		cwdOf,
		flags: ['--overlap-ok'],
		startOf: overlapped,
		briefOf: outsideBrief,
		exitCode: 2,
		output: sessionOf({ by: row.by, flags: '--overlap-ok ', reason }),
		lots: 0,
		signers: [],
	}
}

/** A refused below-class start by `--effort low`: no lot at all. */
function effortRefused(params: Refused & { title: string }): Row {
	const { reason = SPACED, cwdOf = fromMain, ...row } = params
	return {
		...row,
		reason,
		cwdOf,
		flags: ['--effort', 'low'],
		startOf: highClass,
		briefOf: outsideBrief,
		exitCode: 2,
		output: sessionOf({ by: row.by, flags: '--effort low ', reason }),
		lots: 0,
		signers: [],
	}
}

/** A started lot, its go-ahead recorded as `by`. */
function started(params: {
	title: string
	by: string
	flags: string[]
	startOf: Row['startOf']
}): Row {
	return {
		...params,
		reason: APOSTROPHE,
		briefOf: outsideBrief,
		cwdOf: fromMain,
		exitCode: 0,
		output: () => expect.stringContaining(`(by ${params.by}: `),
		lots: 1,
		signers: [params.by],
	}
}

const PLACEHOLDER = '<your name>'

const ROWS: Row[] = [
	overlapRefused({ title: '--overlap-ok by lot-session', by: 'lot-session' }),
	overlapRefused({ title: '--overlap-ok by implementer', by: 'implementer' }),
	overlapRefused({ title: '--overlap-ok by claude', by: 'claude', reason: APOSTROPHE }),
	overlapRefused({ title: '--overlap-ok by independent-reviewer', by: 'independent-reviewer' }),
	overlapRefused({
		title: '--overlap-ok by lot-session from another worktree',
		by: 'lot-session',
		cwdOf: fromOtherWorktree,
	}),
	{
		...overlapRefused({
			title: '--overlap-ok by claude on a brief typed from a subfolder',
			by: 'claude',
			cwdOf: fromSubfolder,
		}),
		briefOf: briefInSubfolder,
	},
	{
		...overlapRefused({ title: '--overlap-ok by a placeholder', by: PLACEHOLDER }),
		output: placeholderOutput,
	},
	{
		...overlapRefused({ title: '--overlap-ok by claude where no lot is met', by: 'claude' }),
		startOf: createStartWorkspace,
	},
	effortRefused({ title: 'effort below the class by lot-session', by: 'lot-session' }),
	effortRefused({ title: 'effort below the class by test-writer', by: 'test-writer' }),
	effortRefused({
		title: 'effort below the class by claude',
		by: 'claude',
		reason: APOSTROPHE,
	}),
	effortRefused({
		title: 'effort below the class by independent-reviewer',
		by: 'independent-reviewer',
	}),
	effortRefused({
		title: 'effort below the class by claude from another worktree',
		by: 'claude',
		cwdOf: fromOtherWorktree,
	}),
	{
		...effortRefused({ title: 'the brief effort below the class by claude', by: 'claude' }),
		flags: [],
		startOf: lowByBrief,
		output: sessionOf({ by: 'claude', flags: '' }),
	},
	{
		...effortRefused({ title: 'effort below the class by a placeholder', by: PLACEHOLDER }),
		output: placeholderOutput,
	},
	started({
		title: '--overlap-ok by a person',
		by: 'michelguerin',
		flags: ['--overlap-ok'],
		startOf: overlapped,
	}),
	started({
		title: '--overlap-ok by the orchestrator',
		by: 'orchestrator',
		flags: ['--overlap-ok'],
		startOf: overlapped,
	}),
	started({
		title: 'effort below the class by a person',
		by: 'michelguerin',
		flags: ['--effort', 'low'],
		startOf: highClass,
	}),
	started({
		title: 'effort below the class by the orchestrator',
		by: 'orchestrator',
		flags: ['--effort', 'low'],
		startOf: highClass,
	}),
]

/** The lot folders the store holds beside the other lot. */
function startedFolders(start: StartWorkspace): string[] {
	return entriesOf(start.store)
		.filter((name) => name !== OTHER_LOT)
		.map((name) => join(start.store, name))
}

/** The `by` of each effort line of the lot folder's `risk.jsonl`; none without the file. */
function effortSignersOf(lotFolder: string): string[] {
	const path = join(lotFolder, 'risk.jsonl')
	if (!existsSync(path)) return []
	return readFileSync(path, 'utf8')
		.split('\n')
		.filter(Boolean)
		.map((text) => JSON.parse(text) as { kind: string; by: string })
		.filter((line) => line.kind === 'effort')
		.map((line) => line.by)
}

/** Who signed the go-ahead of the started lots, each once: their overlap records and effort lines. */
function signersOf(start: StartWorkspace): string[] {
	const signed = startedFolders(start).flatMap((lotFolder) => [
		...readLotOverlaps({ lotFolder }).overlaps.map((record) => record.by),
		...effortSignersOf(lotFolder),
	])
	return [...new Set(signed)]
}

describe(
	'lot start go-aheads are signed by a person or the orchestrator',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ROWS)(
			'$title',
			({ by, reason, flags, startOf, briefOf, cwdOf, exitCode, output, lots, signers }) => {
				const start = startOf()
				const brief = briefOf(start)

				const result = runLot({
					cwd: cwdOf(start),
					argv: ['start', brief.typed, ...flags, '--by', by, '--reason', reason.value],
					now: START_NOW,
				})

				expect({
					exitCode: result.exitCode,
					output: result.output,
					lots: startedFolders(start).length,
					worktrees: createdBy(start).worktrees.length,
					signers: signersOf(start),
				}).toEqual({
					exitCode,
					output: output({ main: start.repository, brief: brief.printed }),
					lots,
					worktrees: lots,
					signers,
				})
			},
		)
	},
)
