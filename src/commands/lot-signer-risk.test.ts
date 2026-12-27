/**
 * R14: `lot risk` below the class through the person-or-orchestrator row of the signer policy (SGN-1 step 4): a lot
 * session, a station and an agent label are refused with no risk line; at or above the class any signer passes; a
 * placeholder is refused on both; a person and the orchestrator lower. A class that cannot be derived now counts as high.
 */
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { createStationLot } from '../../test/lot-station-workspace.ts'
import { derivedLineOf, writeRiskLines } from '../../test/risk-workspace.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A reason and the one shell word the refusal's line writes it as. */
type Reason = { value: string; quoted: string }

const SPACED: Reason = { value: 'late fixes checked', quoted: "'late fixes checked'" }
const APOSTROPHE: Reason = {
	value: "person's late fixes checked",
	quoted: "'person'\\''s late fixes checked'",
}

type Expected = { main: string; name: string }

type Effort = { effort: string; by: string }

type Row = {
	title: string
	by: string
	reason: Reason
	effort: string
	cwdOf: (lot: StationLot) => string
	exitCode: number
	output: (expected: Expected) => unknown
	efforts: Effort[]
}

function fromMain(lot: StationLot): string {
	return lot.cwd
}

/** A linked worktree of the same repository that is not the lot's. */
function fromOtherWorktree(lot: StationLot): string {
	const path = join(temporaryFolder('signer-other-'), 'other')
	git({ root: lot.cwd, args: ['worktree', 'add', '-q', '-b', 'other', path] })
	return realpathSync(path)
}

/** The refusal of a lot session, a station or an agent label, with the line a person runs. */
function sessionOf(params: { by: string; reason?: Reason }) {
	const { by, reason = SPACED } = params
	return function refusal({ main, name }: Expected): string {
		return `lot risk: refused: --by ${by} is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout: cd ${main} && npx --no-install dialecte lot risk ${name} --effort low --class high --by <person> --reason ${reason.quoted}`
	}
}

function placeholderOutput(): string {
	return 'lot risk: refused: --by <your name> is a placeholder, not a name: sign with your own name'
}

/** A refused effort below the class. */
function belowRefused(params: {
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
		effort: 'low',
		exitCode: 2,
		output: sessionOf({ by: row.by, reason }),
		efforts: [],
	}
}

/** A recorded effort line of `effort` signed `by`. */
function recorded(params: { title: string; by: string; effort: string }): Row {
	const { by, effort } = params
	return {
		...params,
		reason: APOSTROPHE,
		cwdOf: fromMain,
		exitCode: 0,
		output: () => expect.stringContaining(`lot risk: effort ${effort} recorded by ${by}`),
		efforts: [{ effort, by }],
	}
}

const PLACEHOLDER = '<your name>'

const ROWS: Row[] = [
	belowRefused({ title: 'below the class by lot-session', by: 'lot-session' }),
	belowRefused({ title: 'below the class by fixer', by: 'fixer' }),
	belowRefused({ title: 'below the class by claude', by: 'claude', reason: APOSTROPHE }),
	belowRefused({ title: 'below the class by independent-reviewer', by: 'independent-reviewer' }),
	belowRefused({
		title: 'below the class by claude from another worktree',
		by: 'claude',
		cwdOf: fromOtherWorktree,
	}),
	{
		...belowRefused({ title: 'below the class by a placeholder', by: PLACEHOLDER }),
		output: placeholderOutput,
	},
	{
		...belowRefused({ title: 'at the class by a placeholder', by: PLACEHOLDER }),
		effort: 'high',
		output: placeholderOutput,
	},
	recorded({ title: 'at the class by claude', by: 'claude', effort: 'high' }),
	recorded({ title: 'at the class by lot-session', by: 'lot-session', effort: 'high' }),
	recorded({ title: 'below the class by a person', by: 'michelguerin', effort: 'low' }),
	recorded({ title: 'below the class by the orchestrator', by: 'orchestrator', effort: 'low' }),
]

/** The effort and signer of each effort line of the lot's `risk.jsonl`; none without the file. */
function effortsOf(lotFolder: string): Effort[] {
	const path = join(lotFolder, 'risk.jsonl')
	if (!existsSync(path)) return []
	return readFileSync(path, 'utf8')
		.split('\n')
		.filter(Boolean)
		.map((text) => JSON.parse(text) as Effort & { kind: string })
		.filter((line) => line.kind === 'effort')
		.map((line) => ({ effort: line.effort, by: line.by }))
}

describe(
	'lot risk below the class is signed by a person or the orchestrator',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ROWS)('$title', ({ by, reason, effort, cwdOf, exitCode, output, efforts }) => {
			const lot = createStationLot()
			writeRiskLines({
				folder: lot.lotFolder,
				lines: [derivedLineOf({ class: 'high', reasons: [] })],
			})
			const main = realpathSync(lot.workspace.repository)

			const result = runLot({
				cwd: cwdOf(lot),
				argv: [
					'risk',
					lot.name,
					'--effort',
					effort,
					'--class',
					'high',
					'--by',
					by,
					'--reason',
					reason.value,
				],
			})

			expect({
				exitCode: result.exitCode,
				output: result.output,
				efforts: effortsOf(lot.lotFolder),
			}).toEqual({ exitCode, output: output({ main, name: lot.name }), efforts })
		})

		it('no class derivable now, none given, a light one recorded: low by lot-session -> refused', () => {
			// the lot's worktree is never made, so no class is derived
			const lot = createStationLot()
			writeRiskLines({
				folder: lot.lotFolder,
				lines: [derivedLineOf({ class: 'light', reasons: [] })],
			})
			const main = realpathSync(lot.workspace.repository)

			const result = runLot({
				cwd: lot.cwd,
				argv: ['risk', lot.name, '--effort', 'low', '--by', 'lot-session', '--reason', 'checked'],
			})

			expect({
				exitCode: result.exitCode,
				output: result.output,
				efforts: effortsOf(lot.lotFolder),
			}).toEqual({
				exitCode: 2,
				output: `lot risk: refused: --by lot-session is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout: cd ${main} && npx --no-install dialecte lot risk ${lot.name} --effort low --by <person> --reason checked`,
				efforts: [],
			})
		})
	},
)
