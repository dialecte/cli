/**
 * The files of the scratch packages of the failed-matcher rows: R-1 and R-2 (`tdd red` over matchers that answer
 * "no", and over errors that are no such answer) and B-1, B-2 (a matcher miss in a base run). Each file is a whole
 * document.
 */
import { ADD_FILE, ADD_SUBTRACTING_TEXT } from './tdd-runners-node-workspace.constants.ts'

export const MATCHER_TEST_FILE = 'src/add.test.ts'

/** R-1: `add` subtracts, so each matcher answers "no". */
const FAILED_MATCHERS_TEST_TEXT = [
	"import { add } from './add.ts'",
	"import { expect, it } from 'vitest'",
	'expect.extend({',
	'\ttoBeSync(received, expected) {',
	'\t\treturn { pass: received === expected, message: () => `sync: ${received} is not ${expected}` }',
	'\t},',
	'\tasync toBeAsync(received, expected) {',
	'\t\treturn { pass: received === expected, message: () => `async: ${received} is not ${expected}` }',
	'\t},',
	'})',
	"it('one of', () => {",
	'\texpect(add(1, 2)).toBeOneOf([3, 4])',
	'})',
	"it('sync', () => {",
	'\texpect(add(1, 2)).toBeSync(3)',
	'})',
	"it('async', async () => {",
	'\tawait expect(add(1, 2)).toBeAsync(3)',
	'})',
	"it('soft', () => {",
	'\texpect.soft(add(1, 2)).toBeSync(3)',
	'})',
	"it('poll', async () => {",
	'\tawait expect.poll(() => add(1, 2), { timeout: 50, interval: 10 }).toBeOneOf([3])',
	'})',
	'',
].join('\n')

/** R-2: a matcher that breaks, one whose message breaks, a miss rethrown as a cause and a hand-made look-alike. */
const REFUSED_MATCHERS_TEST_TEXT = [
	"import { add } from './add.ts'",
	"import { expect, it } from 'vitest'",
	'expect.extend({',
	'\ttoThrowItself() {',
	"\t\tthrow new Error('matcher broke')",
	'\t},',
	'\ttoBreakItsMessage() {',
	'\t\treturn {',
	'\t\t\tpass: false,',
	'\t\t\tmessage: () => {',
	"\t\t\t\tthrow new Error('message broke')",
	'\t\t\t},',
	'\t\t}',
	'\t},',
	'})',
	"it('matcher throws', () => {",
	'\texpect(add(1, 2)).toThrowItself()',
	'})',
	"it('message throws', () => {",
	'\texpect(add(1, 2)).toBreakItsMessage()',
	'})',
	"it('rethrown', () => {",
	'\ttry {',
	'\t\texpect(add(1, 2)).toBeOneOf([3])',
	'\t} catch (error) {',
	"\t\tthrow new Error('wrapped', { cause: error })",
	'\t}',
	'})',
	"it('look-alike', () => {",
	"\tthrow Object.assign(new Error('look-alike'), { actual: add(1, 2), expected: 3 })",
	'})',
	'',
].join('\n')

export const FAILED_MATCHERS_FILES: Record<string, string> = {
	[ADD_FILE]: ADD_SUBTRACTING_TEXT,
	[MATCHER_TEST_FILE]: FAILED_MATCHERS_TEST_TEXT,
}

export const REFUSED_MATCHERS_FILES: Record<string, string> = {
	[ADD_FILE]: ADD_SUBTRACTING_TEXT,
	[MATCHER_TEST_FILE]: REFUSED_MATCHERS_TEST_TEXT,
}

/** B-1: a helper's matcher reads the export the lot adds: `undefined` on the base, so it answers "no". */
export const MATCHER_HELPER_FILE = 'test/product-matcher.ts'
export const MATCHER_HELPER_TEXT = [
	"import { multiply } from '../src/add.ts'",
	"import { expect } from 'vitest'",
	'expect.extend({',
	'\ttoBeTheProduct(received) {',
	'\t\treturn {',
	'\t\t\tpass: received === multiply?.(2, 3),',
	"\t\t\tmessage: () => 'not the product',",
	'\t\t}',
	'\t},',
	'})',
	'',
].join('\n')
export const MATCHER_HELPER_TEST_TEXT = [
	"import '../test/product-matcher.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one', () => {",
	'\t\texpect(6).toBeTheProduct()',
	'\t})',
	'})',
	'',
].join('\n')

/** B-2: a `toBeOneOf` miss on `add`, which the base holds. */
export const ONE_OF_OLD_NAME_TEST_TEXT = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one', () => {",
	'\t\texpect(add(1, 2)).toBeOneOf([3, 4])',
	'\t})',
	'})',
	'',
].join('\n')
