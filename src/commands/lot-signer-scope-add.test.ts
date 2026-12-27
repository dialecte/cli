/**
 * R12: `lot scope --add` through the person-or-orchestrator row of the signer policy (SGN-1 step 4): a lot session, a
 * station and an agent label are refused with no scope change, alone or beside a drop; a drop alone takes any signer; a
 * placeholder is refused on both; a person and the orchestrator add.
 */
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { startRealLot } from '../../test/lot-handover-workspace.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LotHandoverWorkspace } from '../../test/lot-handover-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const ADD = ['--add', 'docs/notes.md']
const DROP = ['--drop', 'src/dataflow/**/*.test.ts']
const BOTH = [...DROP, ...ADD]
const ADD_LINE = '--add docs/notes.md'
const BOTH_LINE = "--drop 'src/dataflow/**/*.test.ts' --add docs/notes.md"

/** A reason and the one shell word the refusal's line writes it as. */
type Reason = { value: string; quoted: string }

const SPACED: Reason = { value: 'late fixes checked', quoted: "'late fixes checked'" }
const APOSTROPHE: Reason = {
	value: "person's late fixes checked",
	quoted: "'person'\\''s late fixes checked'",
}

type Expected = { main: string; name: string }

type Change = { op: string; by: string }

type Row = {
	title: string
	by: string
	reason: Reason
	paths: string[]
	cwdOf: (lot: LotHandoverWorkspace) => string
	exitCode: number
	output: (expected: Expected) => unknown
	changes: Change[]
}

function fromMain(lot: LotHandoverWorkspace): string {
	return lot.start.repository
}

function fromLotWorktree(lot: LotHandoverWorkspace): string {
	return lot.worktree
}

/** A linked worktree of the same repository that is not the lot's. */
function fromOtherWorktree(lot: LotHandoverWorkspace): string {
	const path = join(temporaryFolder('signer-other-'), 'other')
	git({ root: lot.start.repository, args: ['worktree', 'add', '-q', '-b', 'other', path] })
	return realpathSync(path)
}

/** The refusal of a lot session, a station or an agent label, its line carrying `paths`. */
function sessionOf(params: { by: string; paths: string; reason?: Reason }) {
	const { by, paths, reason = SPACED } = params
	return function refusal({ main, name }: Expected): string {
		return `lot scope: refused: --by ${by} is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout: cd ${main} && npx --no-install dialecte lot scope ${name} ${paths} --by <person> --reason ${reason.quoted}`
	}
}

function placeholderOutput(): string {
	return 'lot scope: refused: --by <your name> is a placeholder, not a name: sign with your own name'
}

/** A refused add of `docs/notes.md`, alone. */
function addRefused(params: {
	title: string
	by: string
	reason?: Reason
	cwdOf?: Row['cwdOf']
}): Row {
	const { reason = SPACED, cwdOf = fromMain, ...row } = params
	return {
		...row,
		reason,
		cwdOf,
		paths: ADD,
		exitCode: 2,
		output: sessionOf({ by: row.by, paths: ADD_LINE, reason }),
		changes: [],
	}
}

/** A passing add of `docs/notes.md`. */
function added(by: string): Row {
	return {
		title: `an add by ${by}`,
		by,
		reason: SPACED,
		paths: ADD,
		cwdOf: fromMain,
		exitCode: 0,
		output: () => expect.stringContaining(`added docs/notes.md by ${by}`),
		changes: [{ op: 'add', by }],
	}
}

/** A passing drop alone, which takes any signer. */
function dropped(params: { by: string; cwdOf: Row['cwdOf'] }): Row {
	return {
		...params,
		title: `a drop alone by ${params.by}`,
		reason: APOSTROPHE,
		paths: DROP,
		exitCode: 0,
		output: () => expect.stringContaining(`dropped src/dataflow/**/*.test.ts by ${params.by}`),
		changes: [{ op: 'drop', by: params.by }],
	}
}

const PLACEHOLDER = '<your name>'

const ROWS: Row[] = [
	addRefused({ title: 'an add by lot-session', by: 'lot-session', cwdOf: fromLotWorktree }),
	addRefused({ title: 'an add by test-writer', by: 'test-writer' }),
	addRefused({ title: 'an add by claude', by: 'claude', reason: APOSTROPHE }),
	addRefused({ title: 'an add by independent-reviewer', by: 'independent-reviewer' }),
	addRefused({
		title: 'an add by test-writer from another worktree',
		by: 'test-writer',
		cwdOf: fromOtherWorktree,
	}),
	{
		...addRefused({ title: 'a drop and an add by claude', by: 'claude', reason: APOSTROPHE }),
		paths: BOTH,
		output: sessionOf({ by: 'claude', paths: BOTH_LINE, reason: APOSTROPHE }),
	},
	{
		...addRefused({ title: 'an add by a placeholder', by: PLACEHOLDER }),
		output: placeholderOutput,
	},
	{
		...addRefused({ title: 'a drop alone by a placeholder', by: PLACEHOLDER }),
		paths: DROP,
		output: placeholderOutput,
	},
	dropped({ by: 'lot-session', cwdOf: fromLotWorktree }),
	dropped({ by: 'claude', cwdOf: fromMain }),
	added('michelguerin'),
	added('orchestrator'),
]

/** The op and signer of each line of the lot's `scope-changes.jsonl`; none without the file. */
function changesOf(lot: LotHandoverWorkspace): Change[] {
	const path = join(lot.lotFolder, 'scope-changes.jsonl')
	if (!existsSync(path)) return []
	return readFileSync(path, 'utf8')
		.split('\n')
		.filter(Boolean)
		.map((text) => JSON.parse(text) as Change)
		.map((line) => ({ op: line.op, by: line.by }))
}

describe(
	'lot scope --add is signed by a person or the orchestrator',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ROWS)('$title', ({ by, reason, paths, cwdOf, exitCode, output, changes }) => {
			const lot = startRealLot()
			const main = lot.start.repository

			const result = runLot({
				cwd: cwdOf(lot),
				argv: ['scope', lot.lotName, ...paths, '--by', by, '--reason', reason.value],
			})

			expect({
				exitCode: result.exitCode,
				output: result.output,
				changes: changesOf(lot),
			}).toEqual({ exitCode, output: output({ main, name: lot.lotName }), changes })
		})
	},
)
