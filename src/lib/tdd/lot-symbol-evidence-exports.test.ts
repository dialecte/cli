import {
	INTERFACE_WITHOUT_TYPE_KEYWORD_TEST_TEXT,
	JSON_BASE_TEXT,
	JSON_DEFAULT_IMPORT_TEST_TEXT,
	JSON_FILE,
	JSON_LOT_TEXT,
	MODULE_FILE,
	NEVER_NAMED_IMPORT_TEST_TEXT,
	NEW_AND_NEVER_TEST_TEXT,
	OLD_AND_EXPORT_STAR_TEXT,
	OLD_AND_INTERFACE_AND_CONST_TEXT,
	OLD_AND_TYPE_ALIAS_TEXT,
	OLD_AND_UNPARSABLE_TEXT,
	SECOND_FILE,
	SHAPE_AND_NEVER_TEST_TEXT,
	NEVER_NAMESPACE_READ_TEST_TEXT,
	OLD_AND_INTERFACE_TEXT,
	OLD_AND_OTHER_TEXT,
	OLD_ONLY_TEXT,
	TEST_FILE,
} from '../../../test/lot-symbol-evidence-exports.constants.ts'
import { evidenceOfCase } from '../../../test/lot-symbol-evidence-fixtures.ts'
import { targetsOf } from './lot-symbol-evidence.ts'

import { describe, expect, it } from 'vitest'

import type { EvidenceCase } from '../../../test/lot-symbol-evidence-fixtures.types.ts'
import type { TestCodePath } from './test-code-presence.types.ts'

describe('lotSymbolEvidenceOf: what a modified module really exports', () => {
	const CASES: Record<string, EvidenceCase> = {
		'E1: a default import of a JSON file the lot modifies → none': {
			files: { [TEST_FILE]: JSON_DEFAULT_IMPORT_TEST_TEXT },
			targets: [JSON_FILE],
			base: { [JSON_FILE]: JSON_BASE_TEXT },
			lot: { [JSON_FILE]: JSON_LOT_TEXT },
			expected: undefined,
		},
		'E2: a named import of a name neither side exports, the lot adding another export → none': {
			files: { [TEST_FILE]: NEVER_NAMED_IMPORT_TEST_TEXT },
			targets: [MODULE_FILE],
			base: { [MODULE_FILE]: OLD_ONLY_TEXT },
			lot: { [MODULE_FILE]: OLD_AND_OTHER_TEXT },
			expected: undefined,
		},
		'E3: a namespace read of a name neither side exports, the lot adding another export → none': {
			files: { [TEST_FILE]: NEVER_NAMESPACE_READ_TEST_TEXT },
			targets: [MODULE_FILE],
			base: { [MODULE_FILE]: OLD_ONLY_TEXT },
			lot: { [MODULE_FILE]: OLD_AND_OTHER_TEXT },
			expected: undefined,
		},
		'E4: an import without the type keyword of an interface the lot adds (erased at run time) → none':
			{
				files: { [TEST_FILE]: INTERFACE_WITHOUT_TYPE_KEYWORD_TEST_TEXT },
				targets: [MODULE_FILE],
				base: { [MODULE_FILE]: OLD_ONLY_TEXT },
				lot: { [MODULE_FILE]: OLD_AND_INTERFACE_TEXT },
				expected: undefined,
			},
		'E5: a name the lot supplies through export star, a second target read falsely → the first only':
			{
				files: { [TEST_FILE]: NEW_AND_NEVER_TEST_TEXT },
				targets: [MODULE_FILE, SECOND_FILE],
				base: { [MODULE_FILE]: OLD_ONLY_TEXT, [SECOND_FILE]: OLD_ONLY_TEXT },
				lot: { [MODULE_FILE]: OLD_AND_EXPORT_STAR_TEXT, [SECOND_FILE]: OLD_AND_OTHER_TEXT },
				expected: [{ file: TEST_FILE, target: MODULE_FILE, names: ['NEW'], entirelyNew: false }],
			},
		'E6: a lot text that does not parse, a second target read falsely → the first lacks its read name':
			{
				files: { [TEST_FILE]: NEW_AND_NEVER_TEST_TEXT },
				targets: [MODULE_FILE, SECOND_FILE],
				base: { [MODULE_FILE]: OLD_ONLY_TEXT, [SECOND_FILE]: OLD_ONLY_TEXT },
				lot: { [MODULE_FILE]: OLD_AND_UNPARSABLE_TEXT, [SECOND_FILE]: OLD_AND_OTHER_TEXT },
				expected: [{ file: TEST_FILE, target: MODULE_FILE, names: ['NEW'], entirelyNew: false }],
			},
		'E7: an import without the type keyword of a type alias the lot adds → none': {
			files: { [TEST_FILE]: INTERFACE_WITHOUT_TYPE_KEYWORD_TEST_TEXT },
			targets: [MODULE_FILE],
			base: { [MODULE_FILE]: OLD_ONLY_TEXT },
			lot: { [MODULE_FILE]: OLD_AND_TYPE_ALIAS_TEXT },
			expected: undefined,
		},
		'E8: an interface and a const of the same name, a second target read falsely → the first only':
			{
				files: { [TEST_FILE]: SHAPE_AND_NEVER_TEST_TEXT },
				targets: [MODULE_FILE, SECOND_FILE],
				base: { [MODULE_FILE]: OLD_ONLY_TEXT, [SECOND_FILE]: OLD_ONLY_TEXT },
				lot: { [MODULE_FILE]: OLD_AND_INTERFACE_AND_CONST_TEXT, [SECOND_FILE]: OLD_AND_OTHER_TEXT },
				expected: [{ file: TEST_FILE, target: MODULE_FILE, names: ['Shape'], entirelyNew: false }],
			},
	}

	it.each(Object.entries(CASES))('%s', (_name, fixture) => {
		expect(evidenceOfCase(fixture)).toEqual(fixture.expected)
	})
})

describe('targetsOf: source files only', () => {
	const MODIFIED: TestCodePath = { state: 'modified' }
	function isProduction(path: string): boolean {
		return !path.endsWith('.test.ts')
	}

	it('a modified package.json next to a modified source file → the source file only', () => {
		const paths = new Map<string, TestCodePath>([
			[JSON_FILE, MODIFIED],
			[MODULE_FILE, MODIFIED],
		])
		expect(targetsOf({ paths, isProduction, overlay: {} })).toEqual([MODULE_FILE])
	})
})
