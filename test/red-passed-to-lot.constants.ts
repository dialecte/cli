/** The files the rows of a red passed through a `moved` entry build their lots from. */
export const ADD_FILE = 'src/add.ts'
export const SUB_FILE = 'src/sub.ts'
export const CHECK_FILE = 'test/check.ts'
export const A_FILE = 'src/a.test.ts'
export const C_FILE = 'src/c.test.ts'
export const OLD_FILE = 'src/old.test.ts'
export const NEW_FILE = 'src/new.test.ts'

export const ADD_STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
export const ADD_BUG =
	'export function add(left: number, right: number): number {\n\treturn left - right\n}\n'
export const ADD_DONE =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
export const SUB_STUB =
	"export function sub(left: number, right: number): number {\n\tthrow new Error('not implemented: sub')\n}\n"
export const SUB_DONE =
	'export function sub(left: number, right: number): number {\n\treturn left - right\n}\n'

export const CHECK_STRONG = [
	"import { expect } from 'vitest'",
	'export function check(value: () => number, wanted: number): void {',
	'\texpect(value()).toBe(wanted)',
	'}',
	'',
].join('\n')
export const CHECK_WEAK = [
	"import { expect } from 'vitest'",
	'export function check(value: () => number, wanted: number): void {',
	'\tvoid value',
	'\tvoid wanted',
	'\texpect(1).toBe(1)',
	'}',
	'',
].join('\n')

export const ADD_IMPORT = "import { add } from './add.ts'"
export const SUB_IMPORT = "import { sub } from './sub.ts'"
export const CHECK_IMPORT = "import { check } from '../test/check.ts'"

export const SUM_ASSERTION = 'expect(add(1, 2)).toBe(3)'
export const HELPED_CALL = 'check(() => add(1, 2), 3)'
export const ZERO_ASSERTION = 'expect(add(0, 0)).toBe(0)'
export const TRUE_ASSERTION = 'expect(true).toBe(true)'
export const OTHER_SUM_ASSERTION = 'expect(add(5, 5)).toBe(10)'
export const SUB_ASSERTION = 'expect(sub(3, 1)).toBe(2)'
export const NOT_SUB_ASSERTION = `void sub; ${TRUE_ASSERTION}`
export const REFUSED_CALL = "throw new TypeError('x')"

export const X_FILE = 'src/x.test.ts'
export const MIDDLE_FILE = 'src/e.test.ts'
export const SECOND_FILE = 'src/f2.test.ts'
export const TABLE_FILE = 'src/t.test.ts'

export const SUB_BUG = SUB_DONE.replace('left - right', 'left + right')
export const ADD_PRODUCT = ADD_BUG.replace('left - right', 'left * right')
/** The strong helper asserting `sub` too: the text of a case calling it is unchanged. */
export const CHECK_STRONGER = CHECK_STRONG.replace(
	"import { expect } from 'vitest'",
	"import { expect } from 'vitest'\nimport { sub } from '../src/sub.ts'",
).replace(
	'\texpect(value()).toBe(wanted)',
	'\texpect(value()).toBe(wanted)\n\texpect(sub(3, 1)).toBe(2)',
)

export const REWRITTEN_CALL = `${SUM_ASSERTION}; ${ZERO_ASSERTION}`
export const FOUR_SUM_ASSERTION = 'expect(add(4, 1)).toBe(5)'

/** Two vitest projects over the same test files. */
export const TWO_PROJECTS_CONFIG = [
	"import { defineConfig } from 'vitest/config'",
	"export default defineConfig({ test: { projects: ['unit', 'node'].map((name) => ({ test: { name, include: ['src/**/*.test.ts'] } })) } })",
	'',
].join('\n')

/** The head of a file whose rows of one call are A, proving `add`, and C, proving `sub`. */
export const SIBLING_PRELUDE = [
	ADD_IMPORT,
	SUB_IMPORT,
	"import { describe, expect, it } from 'vitest'",
	'void add; void sub; void describe',
	'',
].join('\n')
export const SIBLING_ROWS: Record<string, string> = {
	A: `() => { ${SUM_ASSERTION} }`,
	C: `() => { ${SUB_ASSERTION} }`,
}

export const MOVE_REASON = 'a merge'
export const REVISE_REASON = 'the case was reworded'
export const ACCEPT_REASON = 'the case is proven by hand'
