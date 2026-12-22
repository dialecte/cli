/** The files and texts of the guard rows: a guard G in file H over production `dep`, and a red in another file. */
export const DEP_FILE = 'src/dep.ts'
export const H_FILE = 'src/h.test.ts'
export const OTHER_FILE = 'src/other.test.ts'
export const OTHER_PRODUCTION_FILE = 'src/other.ts'

export const DEP_STUB =
	"export function dep(): number {\n\tthrow new Error('not implemented: dep')\n}\n"
export const DEP_IMPLEMENTED = 'export function dep(): number {\n\treturn 1\n}\n'
/** A production edit that breaks the import of H (and of nothing else). */
export const DEP_BROKEN = 'export function dep(): number {\n'
/** A production edit that H's cases survive. */
export const DEP_COMMENTED = `// reviewed\n${DEP_IMPLEMENTED}`

export const OTHER_STUB =
	"export function other(): number {\n\tthrow new Error('not implemented: other')\n}\n"

/** The guard G, its edited body (still passing), and the case S added beside it. */
export const G_CALL = "it('dep gives one', () => { expect(dep()).toBe(1) })"
export const G_EDITED_CALL = "it('dep gives one', () => { expect(dep()).toEqual(1) })"
export const S_CALL = "it('dep gives two', () => { expect(dep()).toBe(2) })"
export const G_LABEL = `${H_FILE}::dep gives one`
export const S_LABEL = `${H_FILE}::dep gives two`
export const G_P1_LABEL = `${G_LABEL} [p1]`
export const G_P2_LABEL = `${G_LABEL} [p2]`

export const OTHER_TEST_TEXT = [
	"import { other } from './other.ts'",
	"import { expect, it } from 'vitest'",
	"it('other gives three', () => { expect(other()).toBe(3) })",
	'',
].join('\n')

export const GUARD_PACKAGE_JSON = `${JSON.stringify(
	{
		name: 'demo',
		type: 'module',
		scripts: { 'test:p1': 'vitest run --project p1' },
		devDependencies: { vitest: '^4.1.8' },
	},
	null,
	'\t',
)}\n`

export const GUARD_WORKFLOW_FILE = '.github/workflows/_test.yml'
export const GUARD_WORKFLOW_TEXT = [
	'name: _test',
	'on:',
	'  workflow_call:',
	'jobs:',
	'  test:',
	'    runs-on: ubuntu-24.04',
	'    steps:',
	'      - run: npm run test:p1',
	'',
].join('\n')

/** The config of L-14 after the green: p2 answers H's `./dep.ts` import with a missing file, so H fails in p2 only. */
export const P2_BROKEN_DEP_CONFIG = [
	"import { defineConfig } from 'vitest/config'",
	"import { fileURLToPath } from 'node:url'",
	"const MISSING = fileURLToPath(new URL('./src/missing-dep.ts', import.meta.url))",
	'export default defineConfig({ test: { projects: [',
	"\t{ test: { name: 'p1', include: ['src/**/*.test.ts'] } },",
	"\t{ resolve: { alias: [{ find: /^\\.\\/dep\\.ts$/, replacement: MISSING }] }, test: { name: 'p2', include: ['src/**/*.test.ts'] } },",
	'] } })',
	'',
].join('\n')

export const VITEST_CONFIG_NAME = 'vitest.config.ts'
