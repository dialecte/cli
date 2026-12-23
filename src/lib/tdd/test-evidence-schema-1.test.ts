/**
 * The evidence `lot land`, `lot approve` and `lot review` read from a schema-1 `tests.json`: its own failures and
 * trees, never a file that did not read. Each fixture is a whole file copied from a real lot store.
 */
import { copyFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { testEvidenceFrom } from './test-evidence.ts'
import { readTestsFile } from './tests-record.ts'

import { describe, expect, it } from 'vitest'

/** The folder of the whole `tests.json` documents these rows read. */
const FIXTURES = join(import.meta.dirname, 'fixtures', 'tests-json')

/** The file the named entry of `schema-1-named-failure` failed, and the tree it failed on. */
const NAMED_KEY = 'src/commands/lot-describe.test.ts'

/** The fixture `name`, as the one parser reads it from a lot folder. */
function readOf(name: string) {
	const folder = temporaryFolder('dialecte-evidence-schema-1-')
	copyFileSync(join(FIXTURES, name), join(folder, STORE_FILES.tests))
	return readTestsFile({ folder })
}

/** The fixture `name`'s gate part as written. */
function gateOf(name: string): {
	[field: string]: unknown
	stateHash: string
	failures?: object[]
} {
	return JSON.parse(readFileSync(join(FIXTURES, name), 'utf8')).gate
}

describe('testEvidenceFrom: a schema-1 tests.json', () => {
	it.each([
		{
			title:
				'an empty ledger, judged on its gate part`s tree -> stale (its tdd part is of another tree), nothing failing',
			treeHash: () => gateOf('schema-1-passing.json').stateHash,
		},
		{
			title:
				'an empty ledger, judged on a tree neither part was taken on -> stale, nothing failing',
			treeHash: () => 'f'.repeat(64),
		},
	])('$title', ({ treeHash }) => {
		const evidence = testEvidenceFrom({
			read: readOf('schema-1-passing.json'),
			treeHash: treeHash(),
			heldFiles: new Set(),
		})

		expect(evidence).toEqual({ state: 'stale' })
	})

	it('an empty ledger, its gate and tdd parts of one tree, judged on that tree -> passing', () => {
		const evidence = testEvidenceFrom({
			read: readOf('schema-1-passing-one-tree.json'),
			treeHash: gateOf('schema-1-passing-one-tree.json').stateHash,
			heldFiles: new Set(),
		})

		expect(evidence).toEqual({ state: 'passing' })
	})

	it('one named entry, judged on its tree with its file held -> failing on that key, this tree, numbered 0', () => {
		const gate = gateOf('schema-1-named-failure.json')

		const evidence = testEvidenceFrom({
			read: readOf('schema-1-named-failure.json'),
			treeHash: gate.stateHash,
			heldFiles: new Set([NAMED_KEY]),
		})

		expect(evidence).toEqual({
			state: 'failing',
			failures: [{ part: 'gate', failure: { ...gate.failures?.[0], seq: 0 }, current: true }],
		})
	})

	it.each([
		{
			title: 'no ledger and a test failed -> failing on one nameless entry of this tree, its count',
			name: 'schema-1-pre-ledger-failed-test.json',
			failed: 1,
		},
		{
			title:
				'no ledger and a test file failed -> failing on one nameless entry of this tree, no count',
			name: 'schema-1-pre-ledger-failed-file.json',
			failed: null,
		},
	])('$title', ({ name, failed }) => {
		const gate = gateOf(name)

		const evidence = testEvidenceFrom({
			read: readOf(name),
			treeHash: gate.stateHash,
			heldFiles: new Set(),
		})

		expect(evidence).toEqual({
			state: 'failing',
			failures: [
				{
					part: 'gate',
					failure: {
						key: null,
						mode: gate.mode,
						head: gate.head,
						stateHash: gate.stateHash,
						at: gate.at,
						seq: 0,
						ranFiles: [],
						failed,
					},
					current: true,
				},
			],
		})
	})
})
