/**
 * DR3: a case that fails to load at the base on a new export of a modified module while it reads a name of a
 * declined constants file through a path alias the package's vitest config defines.
 */
export { VITEST_CONFIG_FILE } from './tdd-runners-base-red-workspace.constants.ts'

/** The package's vitest config with an alias `@lim` to its `src` folder. */
export const ALIAS_VITEST_CONFIG_TEXT = [
	"import { fileURLToPath } from 'node:url'",
	"import { defineConfig } from 'vitest/config'",
	'export default defineConfig({',
	"\tresolve: { alias: { '@lim': fileURLToPath(new URL('./src', import.meta.url)) } },",
	'})',
	'',
].join('\n')

/** The test file: a module-scope call of a new export, and a read of a new name of the declined file by the alias. */
export const ALIASED_DECLINED_READ_AND_MODULE_SCOPE_CALL_TEST_TEXT = [
	"import { nextLimit } from '@lim/limits.constants.ts'",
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
