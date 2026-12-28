/**
 * `tdd red` in a package below the top of its repository: a case that passes now is judged on the lot base's copy of
 * that package.
 */
import { join } from 'node:path'

import { git, writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { writeHygieneBaseline } from '../lib/worktree/hygiene.ts'
import { runTdd } from './tdd.ts'

import { describe, expect, it } from 'vitest'

const NOW = new Date('2026-11-17T12:00:00.000Z')
const PACKAGE_PATH = 'packages/demo'
const BUGGY =
	'export function add(left: number, right: number): number {\n\treturn left - right\n}\n'
const FIXED =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const ADD_TEST = [
	"import { add } from './add.ts'",
	"import { expect, it } from 'vitest'",
	"it('one plus two → three', () => { expect(add(1, 2)).toBe(3) })",
	'',
].join('\n')

/**
 * The package folder of a repository whose `main` holds a wrong `add` there, on a lot branch holding the fix and its
 * test; vitest is resolved from the `node_modules` of the repository top.
 */
function fixedPackageBelowTop(): string {
	const repository = createVitestPackage({
		files: {
			[`${PACKAGE_PATH}/package.json`]: `${JSON.stringify({ name: 'demo', type: 'module', devDependencies: { vitest: '^4.1.8' } })}\n`,
			[`${PACKAGE_PATH}/src/add.ts`]: BUGGY,
		},
	})
	const root = join(repository, PACKAGE_PATH)
	git({ root, args: ['switch', '-q', '-c', 'lot'] })
	writeHygieneBaseline({ root, now: NOW, from: 'main' })
	writeFiles({ root, files: { 'src/add.ts': FIXED, 'src/add.test.ts': ADD_TEST } })
	return root
}

describe('tdd red below the top of a repository', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it('a new case that fails on the lot base → judged there: written after the code', async () => {
		const root = fixedPackageBelowTop()

		await expect(runTdd({ cwd: root, argv: ['red'], now: () => NOW })).resolves.toMatchObject({
			output: expect.stringContaining(
				'it ran green and fails on the lot base: written after the code',
			),
		})
	})
})
