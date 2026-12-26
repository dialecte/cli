/** A base commit's package.json that is not JSON is named by its commit and file, never by its text. */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createScratchRepository, git } from '../../../test/scratch-repository.ts'
import { errorTextOf } from '../error-reason.ts'
import { readBaseDeclaredHigh } from './base-declared-high.ts'

import { describe, expect, it } from 'vitest'

/** What `readBaseDeclaredHigh` answers, or tells, over a commit holding `text` as its package.json. */
function readOverCommitted(params: { text: string }): unknown {
	const root = createScratchRepository()
	writeFileSync(join(root, 'package.json'), params.text)
	git({ root, args: ['add', 'package.json'] })
	git({ root, args: ['commit', '-qm', 'chore: a manifest'] })
	const base = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
	try {
		return readBaseDeclaredHigh({ root, base })
	} catch (error) {
		return errorTextOf(error).replace(base, '<base>')
	}
}

describe("a base commit's package.json", () => {
	it.each([
		{
			row: 'M1: not JSON → the commit and the file',
			text: '{ "Setting": FAKE-VALUE }\n',
			expected: '<base>:package.json cannot be read: it is not JSON',
		},
		{
			row: 'M2: empty → the same',
			text: '',
			expected: '<base>:package.json cannot be read: it is not JSON',
		},
		{
			row: 'M3: a declared area that is no list → no area',
			text: '{ "dialecte": { "risk": { "high": "FAKE-VALUE" } } }\n',
			expected: [],
		},
	])('$row', function (row) {
		expect(readOverCommitted({ text: row.text })).toEqual(row.expected)
	})
})
