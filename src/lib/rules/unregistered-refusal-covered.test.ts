/**
 * The guard of the keyed refusals: the modules `covered-modules.json` lists, judged by `rules` at the head, hold no
 * `unregistered-refusal` finding and no `invalid-allow` finding (an allow comment cannot silence the rule).
 * @guard
 */
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { checkRules } from './check-rules.ts'

import { describe, expect, it } from 'vitest'

import type { RuleName } from './check-code-rules.types.ts'

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const COVERED_LIST = join(PACKAGE_ROOT, 'src', 'lib', 'engine-exits', 'covered-modules.json')
const GUARDED_RULES: RuleName[] = ['unregistered-refusal', 'invalid-allow']

/** The covered list as the rule reads it: a JSON array of package paths, read from the file system. */
function readCoveredList(): string[] {
	return JSON.parse(readFileSync(COVERED_LIST, 'utf8')) as string[]
}

describe('the covered modules of the keyed refusals', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('every covered module → no unregistered-refusal finding, no invalid-allow finding', () => {
		const covered = readCoveredList()

		// an empty list would make `checkRules` judge the changed files instead
		expect(covered.length).toBeGreaterThan(0)
		expect(
			checkRules({ root: PACKAGE_ROOT, givenFiles: covered, environment: {} }).findings.filter(
				(finding) => GUARDED_RULES.includes(finding.rule),
			),
		).toEqual([])
	})

	it('the modules of the session read and of the session verbs are covered, by their full paths', () => {
		const expected = [
			'src/commands/lot-prime.ts',
			'src/commands/lot-renew.ts',
			'src/commands/lot-session.ts',
			'src/lib/session/lot-session.ts',
			'src/lib/session/prime.ts',
		]

		expect(
			readCoveredList()
				.filter((entry) => expected.includes(entry))
				.sort(),
		).toEqual(expected)
	})
})
