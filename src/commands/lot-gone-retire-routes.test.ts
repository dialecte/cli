/**
 * The two doors of the case form of `lot gone` that read no lot: the sync `runLot` answers that the case form reads
 * the cases in process (exit 2, as accept and revised do), and the verb's place table sends `gone --by` to the main
 * checkout while `gone` without `--by` stays anywhere.
 */
import { temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { verbPlaceOf } from '../lib/cli-floor/verb-places.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { linesOf } from '../lib/print/print.ts'
import { LOT_NOT_RUN_BY_RUN_LOT } from './lot.constants.ts'
import { runLot } from './lot.ts'

import { describe, expect, it } from 'vitest'

const CASE = 'src/a.test.ts::a > one'
const REASON = 'a reason'
const PERSON = 'a-person'

/** A package folder (its package.json marks the root). */
function packageRoot(): string {
	const root = temporaryFolder('dialecte-retire-routes-')
	writeFiles({ root, files: { 'package.json': '{}\n' } })
	return root
}

describe('lot gone <case> through the sync runLot', () => {
	it.each([
		{ row: 'X13: a case and a reason', argv: ['gone', CASE, REASON] },
		{
			row: 'X13: a case, a reason and the signature',
			argv: ['gone', CASE, REASON, '--by', PERSON, '--lot', 'a-lot'],
		},
	])('$row → exit 2, it reads the cases in process: run it through runLotCommand', ({ argv }) => {
		const result = runLot({ cwd: packageRoot(), argv })

		expect({
			exitCode: result.exitCode,
			printed: linesOf(result.output).filter(
				(shown) =>
					shown === fillMessage({ template: LOT_NOT_RUN_BY_RUN_LOT, values: { verb: 'gone' } }),
			),
		}).toEqual({
			exitCode: 2,
			printed: [fillMessage({ template: LOT_NOT_RUN_BY_RUN_LOT, values: { verb: 'gone' } })],
		})
	})
})

/** The form and the place of the row the words select. */
function placeOf(argv: string[]): { form: string | undefined; place: string | undefined } {
	const row = verbPlaceOf({ argv })
	return { form: row?.form, place: row?.place }
}

describe('the place of lot gone', () => {
	it('X16: gone with --by (a person line) → place main; gone without --by → place anywhere', () => {
		expect({
			withBy: placeOf(['gone', CASE, REASON, '--by', PERSON, '--lot', 'a-lot']),
			withoutBy: placeOf(['gone', 'src/a.test.ts', REASON]),
		}).toEqual({
			withBy: { form: '--by', place: 'main' },
			withoutBy: { form: undefined, place: 'anywhere' },
		})
	})
})
