/**
 * The rows of the base run on which names of the test file one case reaches: through the table of a sibling suite,
 * through what feeds a write, and by the scope a name is declared in. Over the files of the case-reach rows; each test
 * file is a whole document.
 */
import { UNDEFINED_READ_PIN } from './declined-red.constants.ts'
import { declinedRedReasonOf } from './declined-red.ts'
import { textOf } from './lot-symbol-evidence-fixtures.ts'

import { expect } from 'vitest'

import type { ReachOutcome, ReachRow } from './base-red-case-reach.types.ts'

const ADD_IMPORT = "import { add } from './add.ts'"
const FRESH_IMPORT = "import { FRESH } from './limits.constants.ts'"
const STATE_IMPORT = "import { start, started } from './state.ts'"
const VITEST = "import { describe, expect, it } from 'vitest'"

const RED: ReachOutcome = { kind: 'red' }
const PASSES: ReachOutcome = { kind: 'passes' }
const NAMED: ReachOutcome = {
	kind: 'refused',
	reason: declinedRedReasonOf('FRESH of src/limits.constants.ts'),
}
const REFUSED: ReachOutcome = {
	kind: 'refused',
	reason: expect.stringContaining(UNDEFINED_READ_PIN),
}

/** A test file whose case `sets` writes the new name into `held` by `lines`, and whose case `reads` asserts it. */
function written(...lines: string[]): string {
	return textOf(
		FRESH_IMPORT,
		VITEST,
		'const held: { value: unknown } = { value: 0 }',
		...lines,
		"it('reads', () => {",
		'\texpect(held.value).toBe(7)',
		'})',
	)
}

export const SIBLING_SUITE_ROWS: Record<string, ReachRow> = {
	'the new name in the table of a sibling suite whose body hands it to a call at load → refused': {
		test: textOf(
			FRESH_IMPORT,
			STATE_IMPORT,
			VITEST,
			"describe.each([[FRESH]])('sibling', (value) => {",
			'\tstart(value)',
			"\tit('other', () => {})",
			'})',
			"it('reads', () => {",
			'\texpect(started()).toBe(7)',
			'})',
		),
		cases: { reads: NAMED },
	},
}

export const FED_WRITE_ROWS: Record<string, ReachRow> = {
	'a write of a `for ... of` variable in another case, the new name in the looped expression → refused':
		{
			test: written(
				"it('sets', () => {",
				'\tfor (const wanted of [FRESH]) held.value = wanted',
				'})',
			),
			cases: { sets: PASSES, reads: REFUSED },
		},
	'a write of a `for ... in` variable in another case, the new name in the looped expression → refused':
		{
			test: written(
				"it('sets', () => {",
				'\tfor (const wanted in { [String(FRESH)]: 1 }) held.value = Number(wanted)',
				'})',
			),
			cases: { sets: PASSES, reads: REFUSED },
		},
	'a write of a callback parameter in another case, the new name in what the callback is called on → refused':
		{
			test: written(
				"it('sets', () => {",
				'\t;[FRESH].forEach((wanted) => {',
				'\t\theld.value = wanted',
				'\t})',
				'})',
			),
			cases: { sets: PASSES, reads: REFUSED },
		},
	'a write of a row parameter of another test, the new name in its table → refused': {
		test: written("it.each([FRESH])('sets', (wanted) => {", '\theld.value = wanted', '})'),
		cases: { sets: PASSES, reads: REFUSED },
	},
}

export const SCOPE_ROWS: Record<string, ReachRow> = {
	'a local of another case sharing the name of a local of the case → red': {
		test: textOf(
			ADD_IMPORT,
			FRESH_IMPORT,
			VITEST,
			"it('other', () => {",
			'\tconst wanted = FRESH',
			'\texpect(wanted).toBe(7)',
			'})',
			"it('reads', () => {",
			'\tconst wanted = 3',
			'\texpect(add(1, 2)).toBe(wanted)',
			'})',
		),
		cases: { other: NAMED, reads: RED },
	},
	'a local shadowing a module constant, beside a local of another case → the constant reached, the other local not':
		{
			test: textOf(
				ADD_IMPORT,
				FRESH_IMPORT,
				VITEST,
				'const wanted = FRESH',
				"it('shadowing', () => {",
				'\tconst wanted = 3',
				'\texpect(add(1, 2)).toBe(wanted)',
				'})',
				"it('other', () => {",
				'\tconst wide = FRESH',
				'\texpect(wide).toBe(7)',
				'})',
				"it('apart', () => {",
				'\tconst wide = 3',
				'\texpect(add(1, 2)).toBe(wide)',
				'})',
			),
			cases: { shadowing: NAMED, other: NAMED, apart: RED },
		},
	'a write in another case from its own local, beside a case sharing that local name → the write followed, the name not':
		{
			test: textOf(
				ADD_IMPORT,
				FRESH_IMPORT,
				VITEST,
				'let held: unknown = 0',
				"it('sets', () => {",
				'\tconst wanted = FRESH',
				'\theld = wanted',
				'})',
				"it('reads', () => {",
				'\texpect(held).toBe(7)',
				'})',
				"it('apart', () => {",
				'\tconst wanted = 3',
				'\texpect(add(1, 2)).toBe(wanted)',
				'})',
			),
			cases: { sets: PASSES, reads: REFUSED, apart: RED },
		},
	'a write in another case to its own local, beside a write to a shared name → the shared write followed, the local one not':
		{
			test: textOf(
				ADD_IMPORT,
				FRESH_IMPORT,
				VITEST,
				'let held: unknown = 0',
				"it('other', () => {",
				'\tlet wanted: unknown',
				'\twanted = FRESH',
				'\texpect(wanted).toBe(7)',
				'})',
				"it('sets', () => {",
				'\theld = FRESH',
				'})',
				"it('reads', () => {",
				'\tconst wanted = 3',
				'\texpect(add(1, 2)).toBe(wanted)',
				'})',
				"it('shared', () => {",
				'\texpect(held).toBe(7)',
				'})',
			),
			cases: { other: NAMED, sets: PASSES, reads: RED, shared: REFUSED },
		},
	'a literal table sharing its name with the table of another suite and with a written parameter → read by row':
		{
			test: textOf(
				FRESH_IMPORT,
				VITEST,
				'export function fill(ROWS: number[]) {',
				'\tROWS.push(1)',
				'}',
				"describe('a', () => {",
				'\tconst ROWS = [{ wanted: 3 }, { wanted: FRESH }]',
				"\tit.each(ROWS)('n %#', ({ wanted }) => {",
				'\t\texpect(1).toBe(wanted)',
				'\t})',
				'})',
				"describe('b', () => {",
				'\tconst ROWS = [{ wanted: 1 }]',
				"\tit.each(ROWS)('m %#', () => {})",
				'})',
			),
			cases: { 'a > n 0': RED, 'a > n 1': NAMED, 'b > m 0': PASSES },
		},
}
