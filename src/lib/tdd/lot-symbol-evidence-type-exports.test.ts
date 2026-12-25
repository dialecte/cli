import { evidenceOfCase } from '../../../test/lot-symbol-evidence-fixtures.ts'
import {
	HELPER_AND_RELAY_AND_TYPED_TEST_TEXT,
	MODULE_FILE,
	NAMESPACE_AND_TYPED_TEST_TEXT,
	NAMESPACE_PASSED_WHOLE_TEST_TEXT,
	OLD_AND_IMPORTED_BINDING_AND_RELAY_TEXT,
	OLD_AND_INLINE_TYPE_SPECIFIER_TEXT,
	OLD_AND_INTERFACE_AND_CONST_LIST_TEXT,
	OLD_AND_INTERFACE_AND_VALUE_TEXT,
	OLD_AND_INTERFACE_ONLY_TEXT,
	OLD_AND_LOCAL_LIST_OF_INTERFACE_TEXT,
	OLD_AND_LOCAL_LIST_OF_TYPE_ALIAS_TEXT,
	OLD_AND_TYPED_ONLY_TEXT,
	OLD_AND_VALUE_AND_INLINE_TYPE_TEXT,
	OLD_LINE,
	SECOND_FILE,
	SHAPE_AND_TYPED_TEST_TEXT,
	SHAPE_IMPORT_TEST_TEXT,
	TEST_FILE,
	VALUE_AND_SHAPE_IMPORT_TEST_TEXT,
} from '../../../test/lot-symbol-evidence-type-exports.constants.ts'

import { describe, expect, it } from 'vitest'

import type { EvidenceCase } from '../../../test/lot-symbol-evidence-fixtures.types.ts'

describe('lotSymbolEvidenceOf: a name the lot exports only as a type', () => {
	const BASE_TEXT = `${OLD_LINE}\n`

	/** The guard rows: the second target gains a type-only name read without the type keyword (a false read). */
	function guardOf(params: { text: string; lotText: string; names: string[] }): EvidenceCase {
		return {
			files: { [TEST_FILE]: params.text },
			targets: [MODULE_FILE, SECOND_FILE],
			base: { [MODULE_FILE]: BASE_TEXT, [SECOND_FILE]: BASE_TEXT },
			lot: { [MODULE_FILE]: params.lotText, [SECOND_FILE]: OLD_AND_TYPED_ONLY_TEXT },
			expected: [{ file: TEST_FILE, target: MODULE_FILE, names: params.names, entirelyNew: false }],
		}
	}

	const CASES: Record<string, EvidenceCase> = {
		'T1: an inline type specifier in an export list, imported without type → none': {
			files: { [TEST_FILE]: SHAPE_IMPORT_TEST_TEXT },
			targets: [MODULE_FILE],
			base: { [MODULE_FILE]: BASE_TEXT },
			lot: { [MODULE_FILE]: OLD_AND_INLINE_TYPE_SPECIFIER_TEXT },
			expected: undefined,
		},
		'T2: a local export list naming an interface, imported without type → none': {
			files: { [TEST_FILE]: SHAPE_IMPORT_TEST_TEXT },
			targets: [MODULE_FILE],
			base: { [MODULE_FILE]: BASE_TEXT },
			lot: { [MODULE_FILE]: OLD_AND_LOCAL_LIST_OF_INTERFACE_TEXT },
			expected: undefined,
		},
		'T3: a namespace passed on whole, the lot adding only an interface → none': {
			files: { [TEST_FILE]: NAMESPACE_PASSED_WHOLE_TEST_TEXT },
			targets: [MODULE_FILE],
			base: { [MODULE_FILE]: BASE_TEXT },
			lot: { [MODULE_FILE]: OLD_AND_INTERFACE_ONLY_TEXT },
			expected: undefined,
		},
		'T4: a value and a type in one export list → the value only': {
			files: { [TEST_FILE]: VALUE_AND_SHAPE_IMPORT_TEST_TEXT },
			targets: [MODULE_FILE],
			base: { [MODULE_FILE]: BASE_TEXT },
			lot: { [MODULE_FILE]: OLD_AND_VALUE_AND_INLINE_TYPE_TEXT },
			expected: [{ file: TEST_FILE, target: MODULE_FILE, names: ['value'], entirelyNew: false }],
		},
		'T5: a local export list naming a type alias, imported without type → none': {
			files: { [TEST_FILE]: SHAPE_IMPORT_TEST_TEXT },
			targets: [MODULE_FILE],
			base: { [MODULE_FILE]: BASE_TEXT },
			lot: { [MODULE_FILE]: OLD_AND_LOCAL_LIST_OF_TYPE_ALIAS_TEXT },
			expected: undefined,
		},
		'G1: an imported binding passed on by a local list and a re-export from a module, a type-only read of a second target → both names, the first target only':
			guardOf({
				text: HELPER_AND_RELAY_AND_TYPED_TEST_TEXT,
				lotText: OLD_AND_IMPORTED_BINDING_AND_RELAY_TEXT,
				names: ['helper', 'relay'],
			}),
		'G2: an interface and a const of one name in a local list, a type-only read of a second target → the name, the first target only':
			guardOf({
				text: SHAPE_AND_TYPED_TEST_TEXT,
				lotText: OLD_AND_INTERFACE_AND_CONST_LIST_TEXT,
				names: ['Shape'],
			}),
		'G4: a namespace passed on whole, the lot adding an interface and a value, a type-only read of a second target → *, the first target only':
			guardOf({
				text: NAMESPACE_AND_TYPED_TEST_TEXT,
				lotText: OLD_AND_INTERFACE_AND_VALUE_TEXT,
				names: ['*'],
			}),
	}

	it.each(Object.entries(CASES))('%s', (_name, fixture) => {
		expect(evidenceOfCase(fixture)).toEqual(fixture.expected)
	})
})
