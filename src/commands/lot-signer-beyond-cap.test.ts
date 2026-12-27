/**
 * R4: `lot snapshot --beyond-cap --by` through the person row of the signer policy (SGN-1 step 2): from the main
 * checkout, a signer that is no person is told where a person signs, with no decisions row and no round; a placeholder
 * is refused; a person passes.
 */
import { existsSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { landingLotOf } from '../../test/landing-lot.ts'
import { effortLineOf, writeRiskLines } from '../../test/risk-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readDecisions } from '../lib/review-rounds/decisions-table.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A landing lot of effort low (cap 1) whose round 1 is snapshotted: round 2 needs the go-ahead. */
function lotAtCap(): LandingLot {
	const lot = landingLotOf()
	writeRiskLines({ folder: lot.lotFolder, lines: [effortLineOf({ effort: 'low' })] })
	const first = runLot({ cwd: lot.worktree, argv: ['snapshot', lot.name, '--round', '1'] })
	if (first.exitCode !== 0) throw new Error(first.output)
	return lot
}

/** Who the decisions file names, and whether round 2 was written. */
function goAheadTraces(lot: LandingLot): { signers: string[]; round: boolean } {
	const decisions = join(lot.lotFolder, 'decisions.md')

	return {
		signers: existsSync(decisions) ? readDecisions(decisions).map((row) => row.by) : [],
		round: existsSync(join(lot.lotFolder, 'round-2')),
	}
}

type Row = {
	by: string
	outcome: string
	exitCode: number
	output: (main: string) => unknown
	signers: string[]
	round: boolean
}

/** The refusal of a signer that is no person, for the lot's main checkout. */
function noPersonOf(by: string) {
	return function refusal(main: string): string {
		return `lot snapshot --by ${by}: a person signs here, not an orchestrator, a lot session or a station, from the main checkout ${main}`
	}
}

/** The row of a signer the go-ahead refuses. */
function refusedRowOf(params: { by: string; output: Row['output'] }): Row {
	return {
		...params,
		outcome: 'refused, nothing written',
		exitCode: 2,
		signers: [],
		round: false,
	}
}

function placeholderOutput(): string {
	return 'snapshot: refused: --by <your name> is a placeholder, not a name: sign with your own name'
}

function anyOutput(): unknown {
	return expect.any(String)
}

const ROWS: Row[] = [
	refusedRowOf({ by: 'orchestrator', output: noPersonOf('orchestrator') }),
	refusedRowOf({ by: 'lot-session', output: noPersonOf('lot-session') }),
	refusedRowOf({ by: 'test-writer', output: noPersonOf('test-writer') }),
	refusedRowOf({ by: 'claude', output: noPersonOf('claude') }),
	refusedRowOf({ by: '<your name>', output: placeholderOutput }),
	{
		by: 'michelguerin',
		outcome: 'taken',
		exitCode: 0,
		output: anyOutput,
		signers: ['michelguerin'],
		round: true,
	},
]

describe('lot snapshot --beyond-cap --by is a person', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('--by $by -> $outcome', ({ by, exitCode, output, signers, round }) => {
		const lot = lotAtCap()
		const main = realpathSync(lot.workspace.repository)

		const result = runLot({
			cwd: main,
			argv: [
				'snapshot',
				lot.name,
				'--round',
				'2',
				'--beyond-cap',
				'--by',
				by,
				'--reason',
				'one more round',
			],
		})

		expect({
			exitCode: result.exitCode,
			output: result.output,
			...goAheadTraces(lot),
		}).toEqual({ exitCode, output: output(main), signers, round })
	})
})
