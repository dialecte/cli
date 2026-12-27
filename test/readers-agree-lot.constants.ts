/** The lot of the reader-agreement rows whose cases are proven four ways. */
export const ADD_FILE = 'src/add.test.ts'
export const SUB_FILE = 'src/sub.test.ts'
export const ADD_PRODUCTION =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
export const SUB_STUB =
	"export function sub(left: number, right: number): number {\n\tthrow new Error('not implemented: sub')\n}\n"
export const SUB_DONE =
	'export function sub(left: number, right: number): number {\n\treturn left - right\n}\n'
export const SUB_TEST = [
	"import { sub } from './sub.ts'",
	"import { expect, it } from 'vitest'",
	"it('three minus one → two', () => { expect(sub(3, 1)).toBe(2) })",
	'',
].join('\n')

/** The cases of the lot base, by title. */
export const BASE_CASES = {
	'one plus two → three': 'expect(add(1, 2)).toBe(3)',
	'three plus one → four': 'expect(add(3, 1)).toBe(4)',
}
/** A case the change adds that passes on the lot base. */
export const DOUBLE_CALLS = { 'two plus two → four': 'expect(add(2, 2)).toBe(4)' }
/** The file's cases once the second base case is revised. */
export const FOUR_WAYS_CALLS = {
	...BASE_CASES,
	'three plus one → four': 'expect(add(3, 1)).toEqual(4)',
	...DOUBLE_CALLS,
}

export const DOUBLE_CASE = `${ADD_FILE}::add > two plus two → four`
export const TRIPLE_CASE = `${ADD_FILE}::add > three plus one → four`
export const DOUBLE_REASON = 'the base sums right already'
export const TRIPLE_REASON = 'the review asked for another assertion'
export const FOUR_WAYS_NOW = new Date('2026-12-27T12:00:00.000Z')

/** After every run of the lot. */
export const LATER_ACCEPT_AT = '2026-12-27T18:00:00.000Z'

const CHECK = { name: 'check', run: 'true' }
export const FOUR_WAYS_GATE = { gate: { fast: [CHECK], full: [CHECK], hook: [CHECK] } }

/** The lines of the hook's other steps: their tree hash changes with each run. */
export const OTHER_STEP_LINE = /^(gate --hook: (no green record|green)|ok +check )/
