/** The files of a lot whose base branch moves under it, and the lines the tdd verbs answer mid-operation. */
import { testFileOf } from './tdd-store-lot-package.ts'

export const MOVED_BASE_NOW = new Date('2026-12-27T12:00:00.000Z')

export const LOT_BRANCH = 'feat/x'

const STATUS_STUB =
	"export function status(): string {\n\tthrow new Error('not implemented: status')\n}\n"

function wordsOf(words: string[]): string {
	return `export const WORDS = [${words.map((word) => `'${word}'`).join(', ')}]\n`
}

export function statusOf(text: string): string {
	return `export function status(): string {\n\treturn '${text}'\n}\n`
}

/** What `main` holds when the lot is cut. */
export const BASE_FILES = {
	'src/status.ts': statusOf('one'),
	'src/old.ts': "export const OLD = 'old'\n",
	'test/words.ts': wordsOf(['one']),
}

/** The lot's own tests: its words, and the pin of `status()`. */
export const LOT_TEST_FILES = {
	'test/words.ts': wordsOf(['one', 'two']),
	'src/status.test.ts': [
		"import { describe, expect, it } from 'vitest'",
		"import { WORDS } from '../test/words.ts'",
		"import { status } from './status.ts'",
		"describe('status', () => {",
		"\tit('joins the words', () => { expect([status(), WORDS.join(', ')]).toEqual(['one, two', 'one, two']) })",
		'})',
		'',
	].join('\n'),
}

export const LOT_STUB_FILES = { 'src/status.ts': STATUS_STUB }

export const LOT_PRODUCTION_FILES = { 'src/status.ts': statusOf('one, two') }

export const LOT_DELETED_FILE = 'src/old.ts'

/** What arrives with the base: a test and the helper it imports. */
export const ARRIVED_HELPER = 'test/arrived-helper.ts'

export const ARRIVED_FILES = {
	[ARRIVED_HELPER]: 'export function arrived(): number {\n\treturn 2\n}\n',
	'src/arrived.test.ts': testFileOf({
		name: 'arrived',
		from: '../test/arrived-helper.ts',
		calls: { two: 'expect(arrived()).toBe(2)' },
	}),
}

export const MID_OPERATION_LINE =
	'tdd {subcommand}: a merge or a rebase is in progress in this worktree: the lot base is read from the commit before it, so every file it brings in would read as an edit of this lot; finish it and commit it, then run tdd {subcommand} again'

export const MID_SQUASH_LINE =
	"tdd {subcommand}: a squash merge is in progress in this worktree: once committed, every file it brings in stays an edit of this lot; a person can undo it with git reset --merge, which also drops anything staged since (commit or set aside the lot's own edits first; restoring the files leaves the squash in progress, and a squash message left behind triggers this line too), then merge the base without --squash and run tdd {subcommand} again; an automated session does not run the reset: it stops and reports this line"
