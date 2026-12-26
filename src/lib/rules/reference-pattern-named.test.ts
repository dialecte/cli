/** A declared reference pattern that does not compile is told by its setting and position, never by its value. */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { errorTextOf } from '../error-reason.ts'
import { findReferences, readListedPatterns } from './committed-text.ts'

import { describe, expect, it } from 'vitest'

/** What `findReferences` throws over a package declaring `referencePatterns` under `profile`. */
function toldOf(params: { profile?: string; referencePatterns: string[] }): string {
	const root = temporaryFolder('dialecte-pattern-named-')
	writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'scratch', dialecte: params }))
	try {
		findReferences({ text: 'one line', patterns: readListedPatterns(root) })
	} catch (error) {
		return errorTextOf(error)
	}
	return 'nothing thrown'
}

describe('a declared reference pattern that does not compile', () => {
	it.each([
		{
			row: 'N1: a consumer → the setting and the first entry',
			declared: { referencePatterns: ['(FAKE-VALUE'] },
			expected: 'dialecte.referencePatterns, entry #0 is not a valid regular expression',
		},
		{
			row: 'N2: a contributor, the second entry → its position',
			declared: { profile: 'contributor', referencePatterns: ['FAKE-GOOD', '(FAKE-VALUE'] },
			expected: 'dialecte.referencePatterns, entry #1 is not a valid regular expression',
		},
	])('$row', function (row) {
		expect(toldOf(row.declared)).toBe(row.expected)
	})
})
