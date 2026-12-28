import {
	MODULE_FILE,
	OLD_AND_FRESH_TEXT,
	OLD_ONLY_TEXT,
	TEST_CODE_READING_FRESH_TEXT,
	TEST_FILE,
	TEST_HELPER_FILE,
	TEST_IMPORT_TYPE_ONLY_TEXT,
	TEST_NAMING_HELPER_IN_STRING_TEXT,
	TEST_TYPE_ONLY_FILE,
	TEST_TYPES_FILE,
	TEST_VALUE_IMPORT_AND_TYPE_ONLY_TEXT,
} from '../../../test/lot-symbol-evidence-test-roots.constants.ts'
import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { createBaseRunEvidenceReader } from './lot-symbol-evidence-base-run.ts'
import { declarationOfManifest } from './package-declaration.ts'

import { describe, expect, it } from 'vitest'

import type { LotSymbolEvidence } from './lot-symbol-evidence.types.ts'

describe('createBaseRunEvidenceReader: the dependencies are not roots', () => {
	function scratchOf(files: Record<string, string>): string {
		const root = temporaryFolder('evidence-reader-')
		writeFiles({ root, files })
		return root
	}

	/** The evidence of a test file whose dependency list holds `dependencies`, all changed test code reading `fresh`. */
	function evidenceOf(params: { test: string; dependencies: string[] }) {
		const code = Object.fromEntries(
			params.dependencies.map((file) => [file, TEST_CODE_READING_FRESH_TEXT]),
		)
		return createBaseRunEvidenceReader({
			root: scratchOf({ [MODULE_FILE]: OLD_AND_FRESH_TEXT }),
			folder: scratchOf({ [MODULE_FILE]: OLD_ONLY_TEXT, [TEST_FILE]: params.test, ...code }),
			presence: { base: 'HEAD', paths: new Map([[MODULE_FILE, { state: 'modified' }]]) },
			declaration: declarationOfManifest({}),
			overlay: { write: [], remove: [] },
			dependenciesOf: () => params.dependencies,
		})(TEST_FILE)
	}

	const CASES: Record<
		string,
		{ test: string; dependencies: string[]; expected: LotSymbolEvidence | undefined }
	> = {
		'W1: a dependency reached only by an import type, reading a name the lot adds → none': {
			test: TEST_IMPORT_TYPE_ONLY_TEXT,
			dependencies: [TEST_TYPES_FILE],
			expected: undefined,
		},
		'W2: a dependency named only in a string → none': {
			test: TEST_NAMING_HELPER_IN_STRING_TEXT,
			dependencies: [TEST_HELPER_FILE],
			expected: undefined,
		},
		'W3: a dependency reached by a value import, an import type of a second dependency → the value-imported one only':
			{
				test: TEST_VALUE_IMPORT_AND_TYPE_ONLY_TEXT,
				dependencies: [TEST_HELPER_FILE, TEST_TYPE_ONLY_FILE],
				expected: [
					{ file: TEST_HELPER_FILE, target: MODULE_FILE, names: ['fresh'], entirelyNew: false },
				],
			},
	}

	it.each(Object.entries(CASES))('%s', (_name, row) => {
		expect(evidenceOf(row)).toEqual(row.expected)
	})
})
