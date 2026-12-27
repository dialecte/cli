/** The test files of the run-record rows. */

export const RUN_PRODUCTION_FILE = 'src/add.ts'
export const RUN_TEST_FILE = 'src/add.test.ts'
export const RUN_PRODUCTION = 'export function add(a: number, b: number) {\n\treturn a + b\n}\n'
export const RUN_NOW = new Date('2026-12-01T10:00:00.000Z')

/** A test file of `add` holding the calls. */
export function runTestText(calls: string[]): string {
	return [
		"import { add } from './add.ts'",
		"import { expect, it } from 'vitest'",
		...calls,
		'',
	].join('\n')
}

/** It passes on the base too, so its red asks the lot base. */
export const RUN_PASSING_CALL = "it('one plus one', () => { expect(add(1, 1)).toBe(2) })"
/** An assertion red: the lot base is not asked. */
export const RUN_FAILING_CALL = "it('one plus one', () => { expect(add(1, 1)).toBe(3) })"

/** Failing cases enough that the answer of their red is longer than 4096 bytes. */
export const RUN_MANY_CALLS = Array.from(
	{ length: 40 },
	(_, index) =>
		`it('the sum of the two numbers of the row ${index}', () => { expect(add(${index}, 1)).toBe(0) })`,
)
