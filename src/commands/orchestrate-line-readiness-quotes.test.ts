/**
 * The form check of a person line reads quoting as the shell does (P5, `lineReadinessOf`): an escaped quote opens no
 * quoted text, so a note after it is a note; a quoted operator is a word, not an operator.
 */
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { lineReadinessOf } from './orchestrate-line-readiness.ts'

import { describe, expect, it } from 'vitest'

describe('lineReadinessOf: quoting in the form of a line', () => {
	const ACCEPT = 'dialecte lot accept 4 --lot lot-a --by person-a --reason'

	const CASES: Record<
		string,
		{ reason: string; state: 'refused' | 'unchecked'; reasons: string[] }
	> = {
		"a parenthesised note after an escaped quote (it\\'s (night)) -> refused as a note": {
			reason: "it\\'s (night)",
			state: 'refused',
			reasons: ['a note in the command'],
		},
		"a # note after an escaped quote (it\\'s # note) -> refused as a note": {
			reason: "it\\'s # note",
			state: 'refused',
			reasons: ['a note in the command'],
		},
		'a trailing pipe with no command after it (--reason x |) -> refused as more than one command': {
			reason: 'x |',
			state: 'refused',
			reasons: ['more than one command'],
		},
		'a trailing semicolon with no command after it (--reason x ;) -> refused as more than one command':
			{
				reason: 'x ;',
				state: 'refused',
				reasons: ['more than one command'],
			},
		"a quoted && as a value ('&&') -> an ordinary command, not an approve line": {
			reason: "'&&'",
			state: 'unchecked',
			reasons: ['not an approve line'],
		},
	}

	it.each(Object.entries(CASES))('%s', (_title, row) => {
		const folder = temporaryFolder('dialecte-line-quotes-')

		expect(lineReadinessOf({ text: `cd ${folder} && ${ACCEPT} ${row.reason}` })).toEqual({
			state: row.state,
			verb: null,
			reasons: row.reasons,
		})
	})
})
