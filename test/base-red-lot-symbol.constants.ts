/**
 * The files of the scratch packages of the base-run rows U1-U7 (a case that fails at the base on a name the lot adds):
 * the base commit holds `add` and a vitest config; the lot's working tree adds what each row names. Each test file is
 * a whole document.
 */
import {
	VITEST_CONFIG_FILE,
	VITEST_CONFIG_TEXT,
} from './tdd-runners-base-red-workspace.constants.ts'
import {
	ADD_FILE,
	ADD_SUBTRACTING_TEXT,
	ADD_TEST_FILE,
} from './tdd-runners-node-workspace.constants.ts'

export { ADD_FILE, ADD_TEST_FILE }

/** The case every row runs. */
export const ONE_CASE_NAME = 'add > one'

/** The files of the base commit: the config and the wrong `add`. */
export const BASE_FILES: Record<string, string> = {
	[VITEST_CONFIG_FILE]: VITEST_CONFIG_TEXT,
	[ADD_FILE]: ADD_SUBTRACTING_TEXT,
}

/** `add` as the lot ends with it: the base's export kept, `multiply` added. */
export const ADD_KEPT_AND_MULTIPLY_TEXT = [
	'export function add(left: number, right: number): number {',
	'\treturn left - right',
	'}',
	'export function multiply(left: number, right: number): number {',
	'\treturn left * right',
	'}',
	'',
].join('\n')

/** The module the lot adds. */
export const MULTIPLY_FILE = 'src/multiply.ts'
export const MULTIPLY_TEXT =
	'export function multiply(left: number, right: number): number {\n\treturn left * right\n}\n'

/** U1, U2: a helper of the test reads the new export of `add` and calls it, which throws on the base. */
export const HELPER_FILE = 'test/product.ts'
export const HELPER_TEXT = [
	"import { multiply } from '../src/add.ts'",
	'export function product(): number {',
	'\treturn multiply(2, 3)',
	'}',
	'',
].join('\n')
/** U8: the helper checks the new export itself and throws an error of its own kind. */
export const HELPER_GUARD_TEXT = [
	"import { multiply } from '../src/add.ts'",
	'export function product(): number {',
	"\tif (multiply === undefined) throw new Error('multiply missing on the base')",
	'\treturn multiply(2, 3)',
	'}',
	'',
].join('\n')
export const HELPER_TEST_TEXT = [
	"import { product } from '../test/product.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one', () => {",
	'\t\texpect(product()).toBe(6)',
	'\t})',
	'})',
	'',
].join('\n')

/** U3: the test file imports the module the lot adds. */
export const ADDED_MODULE_TEST_TEXT = [
	"import { multiply } from './multiply.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one', () => {",
	'\t\texpect(multiply(2, 3)).toBe(6)',
	'\t})',
	'})',
	'',
].join('\n')

/** U4: a base module throws at load before the added module is reached. */
export const CONFIG_FILE = 'src/config.ts'
export const CONFIG_BASE_TEXT =
	"throw new Error('config broken on the base')\nexport const CONFIG = 0\n"
export const CONFIG_LOT_TEXT = 'export const CONFIG = 1\n'
export const BROKEN_LOAD_TEST_TEXT = ["import './config.ts'", ADDED_MODULE_TEST_TEXT].join('\n')

/** U5: an assertion on a new export that the base lacks, so it reads `undefined`. */
export const UNDEFINED_ASSERTION_TEST_TEXT = [
	"import { multiply } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one', () => {",
	'\t\texpect(multiply).toBe(6)',
	'\t})',
	'})',
	'',
].join('\n')

/** U6: a constants file the lot changes beyond additions (its `LIMIT` changes) and adds `nextLimit` to. */
export const LIMITS_FILE = 'src/limits.constants.ts'
export const LIMITS_BASE_TEXT = 'export const LIMIT = 1\n'
export const LIMITS_LOT_TEXT = [
	'export const LIMIT = 2',
	'export function nextLimit(): number {',
	'\treturn LIMIT + 1',
	'}',
	'',
].join('\n')
export const DECLINED_AND_NEW_EXPORT_TEST_TEXT = [
	"import { nextLimit } from './limits.constants.ts'",
	"import { multiply } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one', () => {",
	'\t\texpect(nextLimit() + multiply(1, 1)).toBe(4)',
	'\t})',
	'})',
	'',
].join('\n')

/** U3b: a module-scope call of a new export of a modified module fails the load. */
export const MODULE_SCOPE_NEW_EXPORT_TEST_TEXT = [
	"import { multiply } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	'const product = multiply(2, 3)',
	"describe('add', () => {",
	"\tit('one', () => {",
	'\t\texpect(product).toBe(6)',
	'\t})',
	'})',
	'',
].join('\n')

/** U4b: a module-scope throw of the test file's own, on a new export of a modified module. */
export const MODULE_SCOPE_THROW_TEST_TEXT = [
	"import { multiply } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"if (multiply === undefined) throw new Error('multiply missing on the base')",
	"describe('add', () => {",
	"\tit('one', () => {",
	'\t\texpect(multiply(2, 3)).toBe(6)',
	'\t})',
	'})',
	'',
].join('\n')

/** U7: reads `add`, which the base holds, and throws its own TypeError. */
export const OLD_NAMES_TEST_TEXT = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one', () => {",
	"\t\tconst missing = JSON.parse('null')",
	'\t\texpect(missing.value).toBe(add(1, 2))',
	'\t})',
	'})',
	'',
].join('\n')
