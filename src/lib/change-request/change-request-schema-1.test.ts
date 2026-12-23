/**
 * The change request's tests lines over a lot whose `tests.json` an older cli wrote (schema 1): its gate counts,
 * never "not recorded". The fixture is a whole file copied from a real lot store.
 */
import { copyFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { GENERIC_NOUNS } from '../host/host.constants.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { readTestsRecord } from '../tdd/tests-record.ts'
import { composeChangeRequest } from './compose-change-request.ts'

import { describe, expect, it } from 'vitest'

/** The repository's own change request template, a whole document. */
const TEMPLATE = readFileSync(
	join(import.meta.dirname, '..', '..', '..', '.github', 'pull_request_template.md'),
	'utf8',
)

describe('composeChangeRequest over a schema-1 tests.json', () => {
	it('an empty ledger with counts, landing its gate part`s tree -> the gate line holds its run`s counts', () => {
		const folder = temporaryFolder('dialecte-change-request-schema-1-')
		copyFileSync(
			join(import.meta.dirname, '..', 'tdd', 'fixtures', 'tests-json', 'schema-1-passing.json'),
			join(folder, STORE_FILES.tests),
		)
		const tests = readTestsRecord({ folder })

		const text = composeChangeRequest({
			template: TEMPLATE,
			sources: {
				messages: [],
				release: false,
				ciOk: false,
				tests,
				treeHash: tests?.gate?.stateHash ?? '',
			},
			nouns: GENERIC_NOUNS,
			kept: undefined,
		})

		expect(text).toMatchObject({
			body: expect.stringContaining(
				'- gate (fast): 5068 of 5068 tests passed, 0 failed, 0 skipped, in 332 files on 131a8fb0d77f',
			),
		})
	})
})
