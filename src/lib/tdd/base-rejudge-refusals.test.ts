/** The re-judges refused before anything runs or is written, each with its line. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { ADD_TEST_FILES, LOST_PASS } from '../../../test/base-rejudge-lot.constants.ts'
import { baseRejudgeLot, countingObserver } from '../../../test/base-rejudge-lot.ts'
import { git, initializeRepository, writeFiles } from '../../../test/scratch-repository.ts'
import { createVitestPackage } from '../../../test/scratch-vitest-package.ts'
import { manifestRefusalOf, readManifest } from '../package-json.ts'
import { rejudgeBaseEvidence } from './base-rejudge.ts'
import { ledgerPath } from './tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-12-01T10:00:00.000Z')

type Row = {
	row: string
	/** The package's root, as the row's refusal needs it. */
	setUp: () => Promise<string> | string
	/** `{ledger}` stands for the ledger's path, `{unread}` for the unread `package.json`'s refusal. */
	refused: string
}

/** A vitest package on a branch of a repository that has no base branch. */
function packageWithoutBaseBranch(): string {
	const root = createVitestPackage({ files: ADD_TEST_FILES })
	git({ root, args: ['branch', '-m', 'trunk'] })
	return root
}

function packageWithUnreadableLedger(): string {
	const root = createVitestPackage({})
	writeFileSync(ledgerPath(root), 'not json')
	return root
}

/** A base-evidence case, then a nested repository among the production files. */
async function lotWithFolderAmongProduction(): Promise<string> {
	const root = await baseRejudgeLot(LOST_PASS)
	initializeRepository({ root: join(root, 'src/nested'), files: { 'index.ts': 'export {}\n' } })
	return root
}

async function lotWithUnknownAcceptKey(): Promise<string> {
	const root = await baseRejudgeLot(LOST_PASS)
	writeFiles({
		root,
		files: { '.dialecte/lot.json': '{"accept":[{"case":"a","reason":"b","x":"c"}]}\n' },
	})
	return root
}

/** A lot with a base-evidence case whose worktree `package.json` does not parse. */
async function lotWithUnreadDeclaration(): Promise<string> {
	const root = await baseRejudgeLot(LOST_PASS)
	writeFiles({ root, files: { 'package.json': '{' } })
	return root
}

/** The refusal of the unread `package.json` at `root`. */
function unreadTextOf(root: string): string {
	const read = readManifest({ root })
	return 'unread' in read ? manifestRefusalOf(read) : ''
}

describe('rejudgeBaseEvidence, refused', function () {
	it.each<Row>([
		{
			row: 'K1 no base branch',
			setUp: packageWithoutBaseBranch,
			refused:
				're-judge: the base evidence is judged at the lot base only, and HEAD has no base branch',
		},
		{
			row: 'K2 a test file that lists no case',
			setUp: () =>
				baseRejudgeLot({
					branch: { 'src/empty.test.ts': 'export {}\n' },
					moved: { 'docs/note.md': 'moved\n' },
				}),
			refused:
				'1 test file(s) of the change list no case: src/empty.test.ts; tdd status names why - fix the load or the config, then run it again',
		},
		{
			row: 'K3 an unreadable ledger',
			setUp: packageWithUnreadableLedger,
			refused: 'the receipts in {ledger} cannot be read (not JSON); move it aside to start again',
		},
		{
			row: 'K4 a base-evidence case and a folder among the production paths',
			setUp: lotWithFolderAmongProduction,
			refused:
				'src/nested is a folder git lists as one entry (a nested repository); tdd hashes files and links only: add it to .git/info/exclude or remove it',
		},
		{
			row: 'K5 a lot-file accept entry with an unknown key',
			setUp: lotWithUnknownAcceptKey,
			refused: '.dialecte/lot.json: unknown key "x" in an "accept" entry (known: case, reason)',
		},
		{
			row: 'K6 an unread declaration',
			setUp: lotWithUnreadDeclaration,
			refused: '{unread}',
		},
	])('$row', { timeout: 60_000 }, async function (row) {
		const root = await row.setUp()
		const path = ledgerPath(root)
		const ledger = existsSync(path) ? readFileSync(path, 'utf8') : undefined

		const { observer, starts } = countingObserver()

		const answer = await rejudgeBaseEvidence({ root, now: () => NOW, observer }).catch(
			function thrown(error: Error) {
				return { threw: error.message }
			},
		)

		expect({
			answer,
			starts: starts(),
			ledgerBytesUnchanged: (existsSync(path) ? readFileSync(path, 'utf8') : undefined) === ledger,
		}).toEqual({
			answer: {
				refused: row.refused
					.replace('{ledger}', path)
					.replace('{unread}', () => unreadTextOf(root)),
			},
			starts: 0,
			ledgerBytesUnchanged: true,
		})
	})
})
