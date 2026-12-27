/**
 * R3: `lot gone --by` through the person row of the signer policy (SGN-1 step 2): from the main checkout, the
 * orchestrator, a lot session, a station and an agent label are told a person signs and nothing is written; a
 * placeholder is refused; a person passes.
 */
import { realpathSync } from 'node:fs'

import { A4_LABEL, A4_RED_AT } from '../../test/retire-lot.constants.ts'
import { retire, retireWordsOf, stateOf, strandedLotOf } from '../../test/retire-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Row = {
	by: string
	outcome: string
	exitCode: number
	output: (main: string) => string
	written: boolean
}

/** The refusal of a signer that is no person, for the lot's main checkout. */
function noPersonOf(by: string) {
	return function refusal(main: string): string {
		return `lot gone --by ${by}: a person signs here, not an orchestrator, a lot session or a station, from the main checkout ${main}`
	}
}

function placeholderOutput(): string {
	return 'gone: refused: --by <your name> is a placeholder, not a name: sign with your own name'
}

function retiredOutput(): string {
	return `lot: retired the red of ${A4_LABEL} (red ${A4_RED_AT.toISOString()}, by michelguerin): never counted, not carried`
}

const REFUSED = 'refused, nothing written'

const ROWS: Row[] = [
	{
		by: 'orchestrator',
		outcome: REFUSED,
		exitCode: 2,
		output: noPersonOf('orchestrator'),
		written: false,
	},
	{
		by: 'lot-session',
		outcome: REFUSED,
		exitCode: 2,
		output: noPersonOf('lot-session'),
		written: false,
	},
	{
		by: 'test-writer',
		outcome: REFUSED,
		exitCode: 2,
		output: noPersonOf('test-writer'),
		written: false,
	},
	{ by: 'claude', outcome: REFUSED, exitCode: 2, output: noPersonOf('claude'), written: false },
	{ by: '<your name>', outcome: REFUSED, exitCode: 2, output: placeholderOutput, written: false },
	{ by: 'michelguerin', outcome: 'retired', exitCode: 0, output: retiredOutput, written: true },
]

describe('lot gone --by is a person', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each(ROWS)('--by $by -> $outcome', async ({ by, exitCode, output, written }) => {
		const stranded = await strandedLotOf({ accepted: false })
		const main = realpathSync.native(stranded.lot.start.repository)
		const before = JSON.stringify(stateOf({ stranded }))

		const result = await retire({
			cwd: stranded.lot.start.repository,
			words: retireWordsOf({ stranded, by }),
		})

		expect({
			exitCode: result.exitCode,
			output: result.output,
			written: JSON.stringify(stateOf({ stranded })) !== before,
		}).toEqual({ exitCode, output: output(main), written })
	})
})
