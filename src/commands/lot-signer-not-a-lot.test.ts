/**
 * R16: `handover run --not-a-lot --by` through the person-or-orchestrator row of the signer policy (SGN-1 step 4): a lot
 * session, a station and an agent label are refused with no decisions row and nothing committed; a placeholder is
 * refused; a person and the orchestrator go ahead.
 */
import { cpSync, existsSync, realpathSync } from 'node:fs'
import { join, relative } from 'node:path'

import { entryNamesOf, headOf, runIn } from '../../test/handover-store-scenario.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { GO_AHEAD_DAY, GO_AHEAD_NOW } from '../../test/store-lot-guard-workspace.constants.ts'
import { plainHandover, stageTheLot } from '../../test/store-lot-guard-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readDecisions } from '../lib/review-rounds/decisions-table.ts'
import { DECISIONS_FILE } from '../lib/review-rounds/review-rounds.constants.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

beforeEach(function fixTheDate() {
	vi.useFakeTimers({ toFake: ['Date'] })
	vi.setSystemTime(GO_AHEAD_NOW)
})

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
	vi.useRealTimers()
})

/** A reason and the one shell word the refusal's line writes it as. */
type Reason = { value: string; quoted: string }

const SPACED: Reason = { value: 'late fixes checked', quoted: "'late fixes checked'" }
const APOSTROPHE: Reason = {
	value: "person's late fixes checked",
	quoted: "'person'\\''s late fixes checked'",
}

type Expected = { main: string; folder: string[] }

/**
 * The folder words as the run is given them and as the refusal's line writes them (none when no folder is typed), and
 * the folder of the hand-over the run takes.
 */
type Folder = { typed: string[]; printed: string[]; at: string }

type Paths = { root: string; folder: string }

type Row = {
	title: string
	by: string
	reason: Reason
	folderOf: (paths: Paths) => Folder
	cwdOf: (root: string) => string
	exitCode: number
	refusals: (expected: Expected) => string[]
	decisions: { decision: string; by: string; when: string }[]
}

/** The hand-over folder typed absolute: it lies outside the main checkout, so it is printed absolute. */
function outsideFolder({ folder }: Paths): Folder {
	return { typed: [folder], printed: [folder], at: folder }
}

/** The same folder typed relative to the main checkout the run starts in. */
function relativeFolder({ root, folder }: Paths): Folder {
	return { typed: [relative(root, folder)], printed: [folder], at: folder }
}

/** A copy of the hand-over inside the main checkout, typed absolute. */
function folderInsideMain({ root, folder }: Paths): Folder {
	const copy = join(root, 'hand overs', 'plain')
	cpSync(folder, copy, { recursive: true })
	return { typed: [copy], printed: ["'hand overs/plain'"], at: copy }
}

/** The hand-over named by its entry in the store, the only one there: no path, printed as the folder it resolves to. */
function storeEntryName({ root, folder }: Paths): Folder {
	return { typed: entryNamesOf(root), printed: [folder], at: folder }
}

/** No folder word: the run takes the one hand-over of the store. */
function noFolder({ folder }: Paths): Folder {
	return { typed: [], printed: [], at: folder }
}

function fromMain(root: string): string {
	return root
}

/** A linked worktree of the repository the hand-over commits into. */
function fromOtherWorktree(root: string): string {
	const path = join(temporaryFolder('signer-other-'), 'other')
	git({ root, args: ['worktree', 'add', '-q', '-b', 'other', path] })
	return realpathSync(path)
}

/** The refusal of a lot session, a station or an agent label, with the line a person runs. */
function sessionOf(params: { by: string; reason: Reason }) {
	const { by, reason } = params
	return function refusal({ main, folder }: Expected): string[] {
		return [
			`handover run: refused: --by ${by} is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout: cd ${main} && npx --no-install dialecte handover run ${[...folder, '--not-a-lot'].join(' ')} --by <person> --reason ${reason.quoted}`,
		]
	}
}

function placeholderOutput(): string[] {
	return [
		'handover run: refused: --by <your name> is a placeholder, not a name: sign with your own name',
	]
}

/** A refused go-ahead of a lot session, a station or an agent label. */
function refused(params: {
	title: string
	by: string
	reason?: Reason
	cwdOf?: Row['cwdOf']
}): Row {
	const { reason = SPACED, cwdOf = fromMain, ...row } = params
	return {
		...row,
		reason,
		folderOf: outsideFolder,
		cwdOf,
		exitCode: 2,
		refusals: sessionOf({ by: row.by, reason }),
		decisions: [],
	}
}

/** A go-ahead written, the run then stopped by the index guard. */
function goneAhead(params: { title: string; by: string }): Row {
	return {
		...params,
		reason: APOSTROPHE,
		folderOf: outsideFolder,
		cwdOf: fromMain,
		exitCode: 1,
		refusals: () => [],
		decisions: [
			{ decision: `not a store lot: ${APOSTROPHE.value}`, by: params.by, when: GO_AHEAD_DAY },
		],
	}
}

const ROWS: Row[] = [
	refused({ title: 'by lot-session', by: 'lot-session' }),
	refused({ title: 'by adjudicator', by: 'adjudicator' }),
	refused({ title: 'by claude', by: 'claude', reason: APOSTROPHE }),
	refused({ title: 'by independent-reviewer', by: 'independent-reviewer' }),
	refused({
		title: 'by claude from another worktree',
		by: 'claude',
		reason: APOSTROPHE,
		cwdOf: fromOtherWorktree,
	}),
	{
		...refused({ title: 'by claude on a folder typed relative', by: 'claude' }),
		folderOf: relativeFolder,
	},
	{
		...refused({ title: 'by claude on a folder inside main typed absolute', by: 'claude' }),
		folderOf: folderInsideMain,
	},
	{
		...refused({ title: 'by claude on a hand-over named by its store entry', by: 'claude' }),
		folderOf: storeEntryName,
	},
	{
		...refused({ title: 'by claude with no folder typed', by: 'claude' }),
		folderOf: noFolder,
	},
	{
		...refused({ title: 'by a placeholder', by: '<your name>' }),
		refusals: placeholderOutput,
	},
	goneAhead({ title: 'by a person', by: 'michelguerin' }),
	goneAhead({ title: 'by the orchestrator', by: 'orchestrator' }),
]

describe(
	'handover run --not-a-lot --by is a person or the orchestrator',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ROWS)(
			'$title',
			async ({ by, reason, folderOf, cwdOf, exitCode, refusals, decisions }) => {
				const plain = plainHandover()
				stageTheLot(plain.root)
				const head = headOf(plain.root)
				const main = realpathSync(plain.root)
				const folder = folderOf({ root: main, folder: realpathSync(plain.folder) })
				const cwd = cwdOf(main)
				const file = join(folder.at, DECISIONS_FILE)

				const run = await runIn({
					cwd,
					argv: [...folder.typed, '--not-a-lot', '--by', by, '--reason', reason.value],
				})

				expect({
					exitCode: run.exitCode,
					refusals: run.lines.filter((line) => line.includes('refused: --by')),
					decisions: existsSync(file) ? readDecisions(file) : [],
					committed: headOf(plain.root) !== head,
				}).toEqual({
					exitCode,
					refusals: refusals({ main, folder: folder.printed }),
					decisions,
					committed: false,
				})
			},
		)
	},
)
