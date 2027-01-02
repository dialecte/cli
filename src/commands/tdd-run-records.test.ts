/** Each `tdd red` and `tdd green` of a lot's worktree is kept in the lot folder, one record per run. */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

import { existingBehaviourLot } from '../../test/accept-standing-lot.ts'
import { reviewThrowawayOf } from '../../test/carry-tdd-workspace.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import {
	RUN_FAILING_CALL,
	RUN_MANY_CALLS,
	RUN_NOW,
	RUN_PASSING_CALL,
	RUN_PRODUCTION,
	RUN_PRODUCTION_FILE,
	RUN_TEST_FILE,
	runTestText,
} from '../../test/tdd-runs.constants.ts'
import { createLotVitestPackage } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runTdd } from './tdd.ts'

import { beforeEach, describe, expect, it, vi } from 'vitest'

/** The other run's record, written at the asked path just before the next publish of a run record; none: no seam. */
const meanwhile = vi.hoisted((): { text: string | undefined } => ({ text: undefined }))

// passes through, but for the armed case: another run takes the number between the listing and the publish
vi.mock('../lib/store/publish.ts', async function takeTheNumberFirst(importOriginal) {
	const original = await importOriginal<typeof import('../lib/store/publish.ts')>()
	return {
		...original,
		publishOnce(params: Parameters<typeof original.publishOnce>[0]): boolean {
			const { text } = meanwhile
			if (text !== undefined && basename(dirname(params.path)) === 'tdd-runs') {
				meanwhile.text = undefined
				writeFileSync(params.path, text)
			}
			return original.publishOnce(params)
		},
	}
})

beforeEach(function disarm() {
	meanwhile.text = undefined
})

type RunRecord = {
	steps: { name: string; files: number; failed: boolean; durationMs: number }[]
	output: string[]
}

/** A lot whose worktree holds one new test file of the calls. */
function runLot(calls: string[]): { root: string; lotFolder: string } {
	const { root, lot } = createLotVitestPackage({
		files: { [RUN_PRODUCTION_FILE]: RUN_PRODUCTION },
	})
	writeFiles({ root, files: { [RUN_TEST_FILE]: runTestText(calls) } })
	return { root, lotFolder: lot.lotFolder }
}

/** `tdd <argv>` in `root`, with the warnings it gave. */
async function ran(params: { root: string; argv: string[] }) {
	const warnings: string[] = []
	const result = await runTdd({
		cwd: params.root,
		argv: params.argv,
		now: () => RUN_NOW,
		warn: (line) => warnings.push(line),
	})
	return { exit: result.exitCode, output: result.output, warnings }
}

/** The names of the lot's run records; none without the folder. */
function recordNames(lotFolder: string): string[] {
	const folder = join(lotFolder, 'tdd-runs')
	return existsSync(folder) ? readdirSync(folder).sort() : []
}

function recordOf(params: { lotFolder: string; run: number }): RunRecord {
	const file = join(params.lotFolder, 'tdd-runs', `${params.run}.json`)
	return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { steps: [], output: [] }
}

describe('the record of a run', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('a red then a green → two records, each with its verb, exit and output whole', async () => {
		const { root, lotFolder } = runLot([RUN_FAILING_CALL])

		const red = await ran({ root, argv: ['red'] })
		const green = await ran({ root, argv: ['green'] })

		expect(recordNames(lotFolder)).toEqual(['1.json', '2.json'])
		expect([recordOf({ lotFolder, run: 1 }), recordOf({ lotFolder, run: 2 })]).toMatchObject(
			[red, green].map((each, index) => ({
				schema: 1,
				run: index + 1,
				package: '',
				verb: index === 0 ? 'red' : 'green',
				argv: [index === 0 ? 'red' : 'green'],
				at: RUN_NOW.toISOString(),
				durationMs: expect.any(Number),
				exit: each.exit,
				output: each.output.split('\n'),
			})),
		)
	})

	it('an output longer than a store line → kept whole', async () => {
		const { root, lotFolder } = runLot(RUN_MANY_CALLS)

		const red = await ran({ root, argv: ['red'] })

		expect(red.output.length).toBeGreaterThan(4096)
		expect(recordOf({ lotFolder, run: 1 }).output.join('\n')).toBe(red.output)
	})

	it('a run refused before its tests ran → recorded', async () => {
		const { root, lotFolder } = runLot([RUN_FAILING_CALL])

		const refused = await ran({ root, argv: ['red', 'src/none.test.ts'] })

		expect(refused.exit).not.toBe(0)
		expect(recordOf({ lotFolder, run: 1 })).toMatchObject({
			exit: refused.exit,
			steps: [],
			output: refused.output.split('\n'),
		})
	})

	it('a record that cannot be written → the same exit and output, one warning line', async () => {
		const free = runLot([RUN_FAILING_CALL])
		const taken = runLot([RUN_FAILING_CALL])
		writeFileSync(join(taken.lotFolder, 'tdd-runs'), '')

		const expected = await ran({ root: free.root, argv: ['red'] })
		const answer = await ran({ root: taken.root, argv: ['red'] })

		expect({ exit: answer.exit, output: answer.output }).toEqual({
			exit: expected.exit,
			output: expected.output,
		})
		expect(answer.warnings).toEqual([expect.stringContaining('tdd-runs')])
	})

	it('a number taken between the listing and the write → the next one, the record there unchanged', async () => {
		const { root, lotFolder } = runLot([RUN_FAILING_CALL])
		meanwhile.text = 'another run'

		const red = await ran({ root, argv: ['red'] })

		expect({
			names: recordNames(lotFolder),
			first: readFileSync(join(lotFolder, 'tdd-runs', '1.json'), 'utf8'),
			warnings: red.warnings,
		}).toEqual({ names: ['1.json', '2.json'], first: 'another run', warnings: [] })
		expect(recordOf({ lotFolder, run: 2 })).toMatchObject({
			run: 2,
			output: red.output.split('\n'),
		})
	})

	it('a red that asks the lot base, then one that does not → two steps, then one', async () => {
		const { root, lotFolder } = runLot([RUN_PASSING_CALL])

		await ran({ root, argv: ['red'] })
		writeFiles({ root, files: { [RUN_TEST_FILE]: runTestText([RUN_FAILING_CALL]) } })
		await ran({ root, argv: ['red'] })

		const step = { files: 1, failed: false, durationMs: expect.any(Number) }
		expect(recordOf({ lotFolder, run: 1 }).steps).toEqual([
			{ ...step, name: 'tdd red: vitest' },
			{ ...step, name: 'tdd red on the lot base: vitest' },
		])
		expect(recordOf({ lotFolder, run: 2 }).steps).toEqual([{ ...step, name: 'tdd red: vitest' }])
	})
})

describe('the runs that are not recorded', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('tdd status in a lot → nothing written', async () => {
		const { root, lotFolder } = runLot([RUN_FAILING_CALL])

		await ran({ root, argv: ['status'] })

		expect(recordNames(lotFolder)).toEqual([])
	})

	it('a red outside a lot → nothing written, no warning', async () => {
		const root = createVitestPackage({ files: { [RUN_PRODUCTION_FILE]: RUN_PRODUCTION } })
		writeFiles({ root, files: { [RUN_TEST_FILE]: runTestText([RUN_FAILING_CALL]) } })

		const red = await ran({ root, argv: ['red'] })

		expect({ folder: recordNames(join(root, '.dialecte', 'lot')), warnings: red.warnings }).toEqual(
			{ folder: [], warnings: [] },
		)
	})

	it('a red in a review throwaway of the lot → nothing written', async () => {
		const lot = await existingBehaviourLot()
		const throwaway = reviewThrowawayOf({
			lot,
			files: {
				[RUN_TEST_FILE]: runTestText([RUN_FAILING_CALL]),
				[RUN_PRODUCTION_FILE]: RUN_PRODUCTION,
			},
		})

		await ran({ root: throwaway, argv: ['red'] })

		expect(recordNames(lot.lotFolder)).toEqual([])
	})
})
