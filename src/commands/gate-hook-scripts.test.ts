/**
 * The cli's own scripts and commit hook: `check` runs no test suite, and the commit hook reads
 * its judge from the judge variable.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { HOOK_JUDGE_VARIABLE } from '../lib/hook-judge.constants.ts'
import { HOOK_FILE } from '../lib/hook-script.constants.ts'

import { describe, expect, it } from 'vitest'

const PACKAGE_ROOT = join(import.meta.dirname, '..', '..')

function readScripts(): Record<string, string> {
	return JSON.parse(readFileSync(join(PACKAGE_ROOT, 'package.json'), 'utf8')).scripts
}

describe("the cli's own scripts and commit hook", () => {
	it('check → type-check, lint:check, format:check, doc:check and schema:check, no suite', () => {
		const { check } = readScripts()

		expect(check).toBe(
			'npm run type-check && npm run lint:check && npm run format:check && npm run doc:check && npm run schema:check',
		)
	})

	it('the commit hook -> reads its judge from the judge variable', () => {
		const hook = readFileSync(join(PACKAGE_ROOT, HOOK_FILE), 'utf8')

		expect(hook).toContain(`\${${HOOK_JUDGE_VARIABLE}`)
	})
})
