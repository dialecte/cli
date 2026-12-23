/**
 * `readCaseHashes`, the one case listing `lot accept` and `lot gone` read, over a change holding a test file whose
 * cases are not listed: a listing failure naming it, never a map without its cases (BRK-1, rows L-1, L-5, L-8..L-11).
 * Each row is a whole scratch package: its configs committed, the changed test files written in the working tree.
 */
import {
	ALL_SKIPPED_TEXT,
	A_FILE,
	DEFAULT_ONLY_CONFIGS,
	B_FILE,
	NO_TEST_CALL_TEXT,
	SKIPPED_CASE_NAME,
	TOP_LEVEL_THROW_TEXT,
} from '../../test/case-listing-failure.constants.ts'
import {
	DEFAULT_CONFIG,
	DEFAULT_CONFIG_TEXT,
	RED_TITLE,
	SRC_TEST,
	SUITE,
	SYNTAX_ERROR_TEXT,
	UNIT_CONFIG,
	UNIT_CONFIG_TEXT,
	UNIT_TEST,
} from '../../test/tdd-bugs-zero-cases.constants.ts'
import {
	createZeroCasePackage,
	redCaseCall,
	zeroCaseTestText,
} from '../../test/tdd-bugs-zero-cases.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { caseLabel } from '../lib/tdd/case-id.ts'
import { CASES_NOT_LISTED_FAILURE } from '../lib/tdd/case-listing.constants.ts'
import { readCaseHashes } from '../lib/tdd/tdd-state.ts'

import { describe, expect, it } from 'vitest'

/** The label of the real red case of a file written with `zeroCaseTestText`. */
function redLabelOf(file: string): string {
	return caseLabel({ file, name: `${SUITE} > ${RED_TITLE}`, project: '' })
}

/** What the listing answers, as a row compares it: the failure, or the labels of the map it holds. */
async function listingOf(root: string): Promise<{ failure: string } | { labels: string[] }> {
	const listed = await readCaseHashes({ root })
	return 'failure' in listed ? listed : { labels: [...listed.hashes.keys()].sort() }
}

/** The failure naming `files`. */
function notListedOf(files: string[]): { failure: string } {
	return {
		failure: fillMessage({
			template: CASES_NOT_LISTED_FAILURE,
			values: { count: String(files.length), files: files.join(', ') },
		}),
	}
}

describe(
	'readCaseHashes over a change holding a test file whose cases are not listed',
	{ timeout: HELPER_SCENARIO_TIMEOUT },
	() => {
		it('L-1: A loads, B does not parse → the listing failure naming B', async () => {
			const root = createZeroCasePackage({
				configs: DEFAULT_ONLY_CONFIGS,
				written: {
					[A_FILE]: zeroCaseTestText({ body: [redCaseCall()] }),
					[B_FILE]: SYNTAX_ERROR_TEXT,
				},
			})

			const listing = await listingOf(root)

			expect(listing).toEqual(notListedOf([B_FILE]))
		})

		it('L-5: L-1 with B fixed → the map holds the cases of A and of B', async () => {
			const root = createZeroCasePackage({
				configs: DEFAULT_ONLY_CONFIGS,
				written: {
					[A_FILE]: zeroCaseTestText({ body: [redCaseCall()] }),
					[B_FILE]: zeroCaseTestText({ body: [redCaseCall()] }),
				},
			})

			const listing = await listingOf(root)

			expect(listing).toEqual({ labels: [redLabelOf(A_FILE), redLabelOf(B_FILE)] })
		})

		it('L-8: a file holding one it, then a top-level throw → the listing failure naming it', async () => {
			const root = createZeroCasePackage({
				configs: DEFAULT_ONLY_CONFIGS,
				written: {
					[A_FILE]: zeroCaseTestText({ body: [redCaseCall()] }),
					[B_FILE]: TOP_LEVEL_THROW_TEXT,
				},
			})

			const listing = await listingOf(root)

			expect(listing).toEqual(notListedOf([B_FILE]))
		})

		it('L-9: a file held by a config the default one does not list → the listing failure naming it', async () => {
			const root = createZeroCasePackage({
				configs: { [DEFAULT_CONFIG]: DEFAULT_CONFIG_TEXT, [UNIT_CONFIG]: UNIT_CONFIG_TEXT },
				written: {
					[A_FILE]: zeroCaseTestText({ body: [redCaseCall()] }),
					[UNIT_TEST]: zeroCaseTestText({ body: [redCaseCall()] }),
				},
			})

			const listing = await listingOf(root)

			expect(listing).toEqual(notListedOf([UNIT_TEST]))
		})

		it('L-10: a file with no test call → the listing failure naming it', async () => {
			const root = createZeroCasePackage({
				configs: DEFAULT_ONLY_CONFIGS,
				written: {
					[A_FILE]: zeroCaseTestText({ body: [redCaseCall()] }),
					[SRC_TEST]: NO_TEST_CALL_TEXT,
				},
			})

			const listing = await listingOf(root)

			expect(listing).toEqual(notListedOf([SRC_TEST]))
		})

		it('L-11: a file whose every case is skipped → the map holds its cases (skipped cases are listed)', async () => {
			const root = createZeroCasePackage({
				configs: DEFAULT_ONLY_CONFIGS,
				written: {
					[A_FILE]: zeroCaseTestText({ body: [redCaseCall()] }),
					[SRC_TEST]: ALL_SKIPPED_TEXT,
				},
			})

			const listing = await listingOf(root)

			expect(listing).toEqual({
				labels: [
					redLabelOf(A_FILE),
					caseLabel({ file: SRC_TEST, name: SKIPPED_CASE_NAME, project: '' }),
				].sort(),
			})
		})
	},
)
