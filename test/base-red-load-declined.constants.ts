/**
 * D1: a test file whose module-scope call of a new export of a modified module fails its load at the base, and that
 * also reads a new name of a constants file the lot changes beyond additions.
 */
export const DECLINED_READ_AND_MODULE_SCOPE_CALL_TEST_TEXT = [
	"import { nextLimit } from './limits.constants.ts'",
	"import { multiply } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	'const product = multiply(2, 3)',
	"describe('add', () => {",
	"\tit('one', () => {",
	'\t\texpect(product + nextLimit()).toBe(9)',
	'\t})',
	'})',
	'',
].join('\n')
