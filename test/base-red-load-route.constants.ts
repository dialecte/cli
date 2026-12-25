/** L1: a test file that imports an added module and reads a new name of a declined constants file. */
export const ADDED_MODULE_AND_DECLINED_NAME_TEST_TEXT = [
	"import { nextLimit } from './limits.constants.ts'",
	"import { multiply } from './multiply.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one', () => {",
	'\t\texpect(nextLimit() + multiply(1, 1)).toBe(4)',
	'\t})',
	'})',
	'',
].join('\n')
