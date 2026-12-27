/**
 * R11: `lot unkeep --by` through the person-or-orchestrator row of the signer policy (SGN-1 step 3): a lot session, a
 * station and an agent label are refused and the keep is left; `lot keep` takes any signer; a placeholder is refused on
 * both; a person and the orchestrator release a keep.
 */
import { realpathSync } from 'node:fs'

import { createBriefWorkspace } from '../../test/brief-workspace.ts'
import { keepTextOf, keepVerb, writeKeepLine } from '../../test/keep-decision-workspace.ts'
import { addBareWorktree, addLotWithoutWorktree } from '../../test/lot-keep-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { BriefWorkspace } from '../../test/brief-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NAME = '0001-repo-kept'

/** The keep line a kept lot holds before the verb runs. */
const EARLIER = { op: 'keep', by: 'person' }

type Line = { op: string; by: string }

/** A reason and the one shell word the refusal's line writes it as. */
type Reason = { value: string; quoted: string }

const SPACED: Reason = { value: 'late fixes checked', quoted: "'late fixes checked'" }
const APOSTROPHE: Reason = {
	value: "person's late fixes checked",
	quoted: "'person'\\''s late fixes checked'",
}

type Row = {
	verb: string
	by: string
	reason: Reason
	cwdOf: (workspace: BriefWorkspace) => string
	outcome: string
	arrange: (lotFolder: string) => void
	exitCode: number
	output: (main: string) => unknown
	lines: Line[]
}

function keptBefore(lotFolder: string): void {
	writeKeepLine({ lotFolder })
}

function notKeptBefore(): void {}

function fromMain(workspace: BriefWorkspace): string {
	return realpathSync(workspace.repository)
}

/** A linked worktree of the same repository that is not the kept lot's. */
function fromOtherWorktree(workspace: BriefWorkspace): string {
	return addBareWorktree({ workspace, name: '0002-repo-other', merged: false }).worktree
}

/** The refusal of a lot session, a station or an agent label, with the line a person runs. */
function sessionOf(params: { by: string; reason?: Reason }) {
	const { by, reason = SPACED } = params
	return function refusal(main: string): string {
		return `lot unkeep: refused: --by ${by} is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout: cd ${main} && npx --no-install dialecte lot unkeep ${NAME} --by <person> --reason ${reason.quoted}`
	}
}

/** The placeholder refusal of `verb`. */
function placeholderOf(verb: string) {
	return function refusal(): string {
		return `lot ${verb}: refused: --by <your name> is a placeholder, not a name: sign with your own name`
	}
}

/** The row of a signer an `unkeep` refuses. */
function refusedRowOf(params: { by: string; output: Row['output']; reason?: Reason }): Row {
	return {
		reason: SPACED,
		cwdOf: fromMain,
		...params,
		verb: 'unkeep',
		outcome: 'refused, the keep left',
		arrange: keptBefore,
		exitCode: 2,
		lines: [EARLIER],
	}
}

/** The row of a signer that releases a keep. */
function releasedRowOf(by: string): Row {
	return {
		verb: 'unkeep',
		by,
		reason: SPACED,
		cwdOf: fromMain,
		outcome: 'released',
		arrange: keptBefore,
		exitCode: 0,
		output: () => expect.stringContaining(`${NAME} no longer kept`),
		lines: [EARLIER, { op: 'unkeep', by }],
	}
}

const ROWS: Row[] = [
	refusedRowOf({ by: 'lot-session', output: sessionOf({ by: 'lot-session' }) }),
	refusedRowOf({ by: 'test-writer', output: sessionOf({ by: 'test-writer' }) }),
	refusedRowOf({
		by: 'claude',
		reason: APOSTROPHE,
		output: sessionOf({ by: 'claude', reason: APOSTROPHE }),
	}),
	refusedRowOf({ by: 'independent-reviewer', output: sessionOf({ by: 'independent-reviewer' }) }),
	{
		...refusedRowOf({ by: 'lot-session', output: sessionOf({ by: 'lot-session' }) }),
		outcome: 'refused from another worktree, the keep left',
		cwdOf: fromOtherWorktree,
	},
	refusedRowOf({ by: '<your name>', output: placeholderOf('unkeep') }),
	releasedRowOf('michelguerin'),
	releasedRowOf('orchestrator'),
	{
		verb: 'keep',
		by: 'lot-session',
		reason: APOSTROPHE,
		cwdOf: fromMain,
		outcome: 'kept',
		arrange: notKeptBefore,
		exitCode: 0,
		output: () => expect.stringContaining(`${NAME} kept by decision: ${APOSTROPHE.value}`),
		lines: [{ op: 'keep', by: 'lot-session' }],
	},
	{
		verb: 'keep',
		by: '<your name>',
		reason: SPACED,
		cwdOf: fromMain,
		outcome: 'refused, nothing written',
		arrange: notKeptBefore,
		exitCode: 2,
		output: placeholderOf('keep'),
		lines: [],
	},
]

/** The op and signer of each line of the lot's `keep.jsonl`. */
function signedLinesOf(lotFolder: string): Line[] {
	return (keepTextOf(lotFolder) ?? '')
		.split('\n')
		.filter(Boolean)
		.map((text) => JSON.parse(text) as Line)
		.map((line) => ({ op: line.op, by: line.by }))
}

describe('lot unkeep --by is a person or the orchestrator', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)(
		'lot $verb --by $by -> $outcome',
		({ verb, by, reason, cwdOf, arrange, exitCode, output, lines }) => {
			const workspace = createBriefWorkspace()
			const lotFolder = addLotWithoutWorktree({ workspace, name: NAME, state: 'committed' })
			arrange(lotFolder)
			const main = realpathSync(workspace.repository)

			const result = keepVerb({
				cwd: cwdOf(workspace),
				verb,
				words: [NAME, '--by', by, '--reason', reason.value],
			})

			expect({
				exitCode: result.exitCode,
				output: result.output,
				lines: signedLinesOf(lotFolder),
			}).toEqual({ exitCode, output: output(main), lines })
		},
	)
})
