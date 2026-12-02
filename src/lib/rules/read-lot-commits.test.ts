/** `readLotCommits`: the trailers git itself reads from a lot commit's message, whatever the repository's config. */
import { createScratchRepository, git } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readLotCommits } from './commit-messages.ts'

import { describe, expect, it } from 'vitest'

import type { CommitTrailer } from './commit-messages.types.ts'

/** A made-up word standing for a host signature: the table is not read here. */
const SIGNATURE_WORD = 'agent-host-x'

const NAME_A = 'person-a'
const MAIL_A = 'a@example.test'
const NAME_B = 'person-b'
const MAIL_B = 'b@example.test'
const PERSON_A = `${NAME_A} <${MAIL_A}>`
const PERSON_B = `${NAME_B} <${MAIL_B}>`

/** What a case changes in the repository before the commit is read: `config` keys, then `afterCommit`. */
type ReadCase = {
	message: string
	config?: Record<string, string>
	/** Runs once the lot commit exists, `lotSha` being its sha and `baseSha` its parent's. */
	afterCommit?: (params: { root: string; lotSha: string; baseSha: string }) => void
	expected: CommitTrailer[]
}

/** The unit-separator byte `git log` formats are split on. */
const UNIT_SEPARATOR = '\x1f'

/** The record-separator byte a trailer's key and value are split on, the first one only. */
const RECORD_SEPARATOR = '\x1e'

const readCases: Record<string, ReadCase> = {
	'a Co-authored-by trailer in the last block → one trailer, its key and value': {
		message: `feat(x): x answers one\n\nThe change itself.\n\nCo-authored-by: ${PERSON_A}\n`,
		expected: [{ key: 'Co-authored-by', value: PERSON_A }],
	},
	'a trailer-shaped line in a middle paragraph followed by prose → no trailer': {
		message: [
			'feat(x): x answers one',
			'',
			`The ${SIGNATURE_WORD} sync target is left as it is.`,
			'',
			`Co-authored-by: ${PERSON_A}`,
			'',
			'More prose after it, so that paragraph is no trailer block.',
			'',
		].join('\n'),
		expected: [],
	},
	'a folded value (continuation line) → one value joined with one space': {
		message: `feat(x): x answers one\n\nThe change itself.\n\nReviewed-by: ${NAME_A}\n   <${MAIL_A}>\n`,
		expected: [{ key: 'Reviewed-by', value: PERSON_A }],
	},
	'a last block mixing prose with a Signed-off-by line and enough trailers → its trailers': {
		message: [
			'feat(x): x answers one',
			'',
			'The change itself.',
			'',
			'A line of prose inside the last block.',
			`Signed-off-by: ${PERSON_A}`,
			`Co-authored-by: ${PERSON_B}`,
			'',
		].join('\n'),
		expected: [
			{ key: 'Signed-off-by', value: PERSON_A },
			{ key: 'Co-authored-by', value: PERSON_B },
		],
	},
	'no trailer block → []': {
		message: 'feat(x): x answers one\n\nThe change itself.\n',
		expected: [],
	},
	'a repository with trailer.separators=# → the Co-authored-by trailer all the same': {
		message: `feat(x): x answers one\n\nThe change itself.\n\nCo-authored-by: ${PERSON_A}\n`,
		config: { 'trailer.separators': '#' },
		expected: [{ key: 'Co-authored-by', value: PERSON_A }],
	},
	'a repository with core.commentChar=C → the Co-authored-by trailer all the same': {
		message: `feat(x): x answers one\n\nThe change itself.\n\nCo-authored-by: ${PERSON_A}\n`,
		config: { 'core.commentChar': 'C' },
		expected: [{ key: 'Co-authored-by', value: PERSON_A }],
	},
	"a replace ref standing a commit without trailers in for the lot commit → the lot commit's own trailers":
		{
			message: `feat(x): x answers one\n\nThe change itself.\n\nCo-authored-by: ${PERSON_A}\n`,
			afterCommit: function replaceByPlainCommit({ root, lotSha, baseSha }) {
				const plainSha = git({
					root,
					args: ['commit-tree', `${lotSha}^{tree}`, '-p', baseSha, '-m', 'feat(x): a plain commit'],
				}).trim()
				git({ root, args: ['replace', lotSha, plainSha] })
			},
			expected: [{ key: 'Co-authored-by', value: PERSON_A }],
		},
	'a repository with i18n.logOutputEncoding=UTF-16 → the trailers read as with UTF-8': {
		message: `feat(x): x answers one\n\nThe change itself.\n\nCo-authored-by: ${PERSON_A}\nReviewed-by: ${PERSON_B}\n`,
		config: { 'i18n.logOutputEncoding': 'UTF-16' },
		expected: [
			{ key: 'Co-authored-by', value: PERSON_A },
			{ key: 'Reviewed-by', value: PERSON_B },
		],
	},
	'a trailer value holding a unit-separator byte glued to a word → the byte read as one space, the token in that value, the same key':
		{
			message: `feat(x): x answers one\n\nThe change itself.\n\nCo-authored-by: ${NAME_A}${UNIT_SEPARATOR}${SIGNATURE_WORD}\n`,
			expected: [{ key: 'Co-authored-by', value: `${NAME_A} ${SIGNATURE_WORD}` }],
		},
	'a trailer value holding a record-separator byte → the whole value after the first one': {
		message: `feat(x): x answers one\n\nThe change itself.\n\nCo-authored-by: ${NAME_A}${RECORD_SEPARATOR}${SIGNATURE_WORD}\n`,
		expected: [{ key: 'Co-authored-by', value: `${NAME_A}${RECORD_SEPARATOR}${SIGNATURE_WORD}` }],
	},
}

/** Makes a repository with one lot commit of `testCase` on top of its start commit, and reads the lot back. */
function readOneLotCommit(testCase: ReadCase): CommitTrailer[] {
	const root = createScratchRepository()
	const baseSha = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
	git({
		root,
		args: ['commit', '-q', '--allow-empty', '-m', testCase.message],
	})
	const lotSha = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
	for (const [key, value] of Object.entries(testCase.config ?? {}))
		git({ root, args: ['config', key, value] })
	testCase.afterCommit?.({ root, lotSha, baseSha })
	try {
		return readLotCommits({ root, base: baseSha }).flatMap((commit) => commit.trailers)
	} catch (error) {
		// a read that throws shows in the asserted value, so the case fails on its assertion
		return [{ key: 'read failed', value: error instanceof Error ? error.message : String(error) }]
	}
}

describe('readLotCommits', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	for (const [title, testCase] of Object.entries(readCases))
		it(title, () => {
			expect(readOneLotCommit(testCase)).toEqual(testCase.expected)
		})
})
