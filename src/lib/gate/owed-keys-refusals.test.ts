/** `withoutChangedWord`: a command whose words the shell would expand or whose files are already filtered is not rewritten. */
import { OWED_NOT_REWRITABLE_NOTE } from './owed-keys.constants.ts'
import { withoutChangedWord } from './owed-keys.ts'

import { describe, expect, it } from 'vitest'

const REFUSED = { note: OWED_NOT_REWRITABLE_NOTE }

describe('withoutChangedWord: a word the shell expands', () => {
	it('a $VAR word → not rewritten, the note', () => {
		expect(withoutChangedWord({ run: 'npx vitest run --changed --project "$P"' })).toEqual(REFUSED)
	})

	it('a $(..) substitution → not rewritten, the note', () => {
		expect(withoutChangedWord({ run: 'vitest run --changed --project=$(echo node)' })).toEqual(
			REFUSED,
		)
	})

	it('a backquote substitution → not rewritten, the note', () => {
		expect(withoutChangedWord({ run: 'npx vitest run --changed --project=`echo node`' })).toEqual(
			REFUSED,
		)
	})

	it('a glob word → not rewritten, the note', () => {
		expect(withoutChangedWord({ run: 'npx vitest run --changed --project=nod*' })).toEqual(REFUSED)
	})
})

describe('withoutChangedWord: a file filter already in the command', () => {
	it('a positional filter before --changed → not rewritten, the note', () => {
		expect(withoutChangedWord({ run: 'npx vitest run src/lib --changed' })).toEqual(REFUSED)
	})

	it('a positional filter after a flag and its value, before --changed → not rewritten, the note', () => {
		expect(withoutChangedWord({ run: 'npx vitest run --project node src/lib --changed' })).toEqual(
			REFUSED,
		)
	})
})
