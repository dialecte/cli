import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { OPEN_NOTE_OTHER, OPEN_NOTE_STATES } from '../lib/tdd/file-freeze.constants.ts'
import { runGate } from './gate.ts'
import { runTdd } from './tdd.ts'

import { describe, expect, it } from 'vitest'

const NOW = new Date('2026-12-20T12:00:00.000Z')

const GATE_CONFIG = { gate: { fast: [{ name: 'check', run: 'true' }] } }

const ADD = 'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'

/** The base's test file: one case, which passes. */
const BASE_TEST = [
	"import { add } from './add.ts'",
	"import { expect, it } from 'vitest'",
	"it('base case', () => { expect(add(1, 2)).toBe(3) })",
	'',
].join('\n')

/** The lot's test file: the base case, and a new case that already passes, so a red refuses it. */
const LOT_TEST = `${BASE_TEST}it('new case', () => { expect(add(2, 2)).toBe(4) })\n`

/** The open note of a row with no refusal of its own: its file is open, one row of it refused (design FRZ-1 D5). */
const NOTE = fillMessage({
	template: OPEN_NOTE_OTHER,
	values: { state: OPEN_NOTE_STATES.open, count: '1' },
})

/** A package whose base holds the production and the test file, the lot's test file in the working tree, red run once. */
async function redRefusedPackage(): Promise<string> {
	const root = createVitestPackage({
		dialecte: GATE_CONFIG,
		files: { 'src/add.ts': ADD, 'src/add.test.ts': BASE_TEST },
	})
	writeFileSync(join(root, 'src/add.test.ts'), LOT_TEST)
	await runTdd({ cwd: root, argv: ['red'], now: () => NOW })
	return root
}

describe(
	'a base case unchanged beside a new case a red refused',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('a base case unchanged beside a new case refused at red -> tdd status gives its line the open note: its file is open, one row refused, not this one', async () => {
			const root = await redRefusedPackage()

			const status = await runTdd({ cwd: root, argv: ['status'], now: () => NOW })

			expect(status.output.split('\n')).toContain(
				`test edited after red  src/add.test.ts::base case  ${NOTE}`,
			)
		})

		it("the same file -> the gate's tdd step lists the case line with the same open note", async () => {
			const root = await redRefusedPackage()

			// the gate's hygiene step wants the new files declared; the lot's files are under src/
			const result = await runGate({ cwd: root, argv: ['--declare', 'src/'] })

			expect(result.output.split('\n')).toContain(
				`test edited after red  src/add.test.ts::base case  ${NOTE}`,
			)
		})
	},
)
