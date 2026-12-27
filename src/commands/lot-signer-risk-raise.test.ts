/**
 * R5: `lot risk` raising the cap through the person row of the signer policy (SGN-1 step 2): from the main checkout, a
 * signer that is no person is told where a person signs and `risk.jsonl` is unchanged; a placeholder is refused; a
 * person passes.
 */
import { readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { landingLotOf } from '../../test/landing-lot.ts'
import { effortLineOf, writeRiskLines } from '../../test/risk-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Expected = { main: string; risk: string }

type Row = {
	by: string
	outcome: string
	exitCode: number
	output: (expected: Expected) => string
	written: boolean
}

/** The refusal of a signer that is no person, for the lot's main checkout. */
function noPersonOf(by: string) {
	return function refusal({ main }: Expected): string {
		return `lot risk --by ${by}: a person signs here, not an orchestrator, a lot session or a station, from the main checkout ${main}`
	}
}

/** The row of a signer the raise refuses. */
function refusedRowOf(params: { by: string; output: Row['output'] }): Row {
	return { ...params, outcome: 'refused, nothing written', exitCode: 2, written: false }
}

function placeholderOutput(): string {
	return 'risk: refused: --by <your name> is a placeholder, not a name: sign with your own name'
}

function recordedOutput({ risk }: Expected): string {
	return `lot risk: effort high recorded by michelguerin - ${risk}`
}

const ROWS: Row[] = [
	refusedRowOf({ by: 'orchestrator', output: noPersonOf('orchestrator') }),
	refusedRowOf({ by: 'lot-session', output: noPersonOf('lot-session') }),
	refusedRowOf({ by: 'test-writer', output: noPersonOf('test-writer') }),
	refusedRowOf({ by: 'claude', output: noPersonOf('claude') }),
	refusedRowOf({ by: '<your name>', output: placeholderOutput }),
	{ by: 'michelguerin', outcome: 'recorded', exitCode: 0, output: recordedOutput, written: true },
]

describe('lot risk raising the cap is signed by a person', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('--by $by -> $outcome', ({ by, exitCode, output, written }) => {
		const lot = landingLotOf()
		writeRiskLines({ folder: lot.lotFolder, lines: [effortLineOf({ effort: 'low' })] })
		const main = realpathSync(lot.workspace.repository)
		const risk = join(lot.lotFolder, 'risk.jsonl')
		const before = readFileSync(risk, 'utf8')

		const result = runLot({
			cwd: main,
			argv: ['risk', lot.name, '--effort', 'high', '--by', by],
		})

		expect({
			exitCode: result.exitCode,
			output: result.output,
			written: readFileSync(risk, 'utf8') !== before,
		}).toEqual({ exitCode, output: output({ main, risk }), written })
	})
})
