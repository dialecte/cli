/**
 * A `*.generated.*` file is production for `tdd`: broken outside a green case's call it refuses
 * the red, and regenerated alone since the red it counts at the green. Each case runs real vitest runs on its own
 * scratch package.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import {
	TDO_ADD_TEST,
	TDO_ADD_TEST_GROWN,
	TDO_CASE,
	TDO_GUARD_SCENARIO_TIMEOUT,
	TDO_NOW,
} from '../../test/tdo-guard-production.constants.ts'
import { readLedger, receiptsSince, recordedSince, tdd } from '../../test/tdo-guard-production.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { ROLLBACK_REFUSALS } from '../lib/tdd/tdd.constants.ts'

import { describe, expect, it } from 'vitest'

const GENERATED_FILE = 'src/offset.generated.ts'

/** The generator's right and broken outputs. */
const OFFSET_RIGHT = 'export const OFFSET = 0\n'
const OFFSET_BROKEN = 'export const OFFSET = 1\n'

const ADD_STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"

/** `add` over the generated offset: right only while the generated file is. */
const ADD_OVER_GENERATED = [
	"import { OFFSET } from './offset.generated.ts'",
	'',
	'export function add(left: number, right: number): number {',
	'\treturn left + right + OFFSET',
	'}',
	'',
].join('\n')

const GUARD_LINE = fillMessage({
	template: ROLLBACK_REFUSALS.guard,
	values: { case: `${TDO_CASE.file}::${TDO_CASE.name}`, at: TDO_NOW.toISOString() },
})

describe('tdd over a generated file', { timeout: TDO_GUARD_SCENARIO_TIMEOUT }, () => {
	it('a red over a green whose generated file was broken outside the call → refused, production went back on a green', async () => {
		const root = createVitestPackage({})
		writeFiles({
			root,
			files: {
				[GENERATED_FILE]: OFFSET_RIGHT,
				'src/add.ts': ADD_STUB,
				[TDO_CASE.file]: TDO_ADD_TEST,
			},
		})
		await tdd({ cwd: root, argv: ['red'] })
		writeFileSync(join(root, 'src/add.ts'), ADD_OVER_GENERATED)
		await tdd({ cwd: root, argv: ['green'] })
		writeFiles({
			root,
			files: { [GENERATED_FILE]: OFFSET_BROKEN, [TDO_CASE.file]: TDO_ADD_TEST_GROWN },
		})
		const before = readLedger(root).entries.length

		const red = await tdd({ cwd: root, argv: ['red'] })

		expect({
			exitCode: red.exitCode,
			refusalLine: red.output.split('\n').includes(GUARD_LINE),
			recorded: recordedSince({ root, before }),
		}).toEqual({ exitCode: 1, refusalLine: true, recorded: ['refused'] })
	})

	it('a green when the only change since the red is a regenerated file → the green is recorded', async () => {
		const root = createVitestPackage({})
		writeFiles({
			root,
			files: {
				[GENERATED_FILE]: OFFSET_BROKEN,
				'src/add.ts': ADD_OVER_GENERATED,
				[TDO_CASE.file]: TDO_ADD_TEST,
			},
		})
		await tdd({ cwd: root, argv: ['red'] })
		writeFileSync(join(root, GENERATED_FILE), OFFSET_RIGHT)
		const before = readLedger(root).entries.length

		const green = await tdd({ cwd: root, argv: ['green'] })

		expect({
			exitCode: green.exitCode,
			receipts: receiptsSince({ root, before }),
		}).toEqual({ exitCode: 0, receipts: [`green ${TDO_CASE.name}`] })
	})
})
