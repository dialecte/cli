/** The `add` module before its implementation: the test station's red runs against it. */
export const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"

/** The `add` module as the implement station leaves it: the green of `ADD_TEST`. */
export const IMPLEMENTED =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'

/** The one test file of the `add` module. */
export const ADD_TEST = [
	"import { add } from './add.ts'",
	"import { expect, it } from 'vitest'",
	"it('one plus two → three', () => { expect(add(1, 2)).toBe(3) })",
	'',
].join('\n')
