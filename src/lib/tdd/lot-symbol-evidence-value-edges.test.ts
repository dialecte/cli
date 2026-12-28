import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { evidenceOfCase } from '../../../test/lot-symbol-evidence-fixtures.ts'
import {
	DYNAMIC_IMPORT_AND_TYPE_ONLY_TEST_TEXT,
	EXPORT_TYPE_FROM_TEST_TEXT,
	HELPER_FILE,
	HELPER_READING_FRESH_TEXT,
	IMPORT_TYPE_ONLY_TEST_TEXT,
	MOCKED_HELPER_TEST_TEXT,
	MODULE_FILE,
	OLD_AND_FRESH_TEXT,
	OLD_ONLY_TEXT,
	READS_FRESH_TEST_TEXT,
	TEST_FILE,
	TYPE_ONLY_FILE,
	TYPES_FILE,
	TYPES_READING_FRESH_TEXT,
	VALUE_EXPORT_READING_FRESH_TEXT,
	VALUE_IMPORT_AND_TYPE_ONLY_TEST_TEXT,
} from '../../../test/lot-symbol-evidence-value-edges.constants.ts'
import { createBaseRunEvidenceReader } from './lot-symbol-evidence-base-run.ts'
import { declarationOfManifest } from './package-declaration.ts'

import { afterEach, describe, expect, it } from 'vitest'

import type { EvidenceCase } from '../../../test/lot-symbol-evidence-fixtures.types.ts'

describe('lotSymbolEvidenceOf: only the edges that load a file reach it', () => {
	function reachedBy(params: {
		test: string
		overlaidFile: string
		overlaidText: string
	}): EvidenceCase {
		return {
			files: { [TEST_FILE]: params.test },
			overlaid: { [params.overlaidFile]: params.overlaidText },
			targets: [MODULE_FILE],
			base: { [MODULE_FILE]: OLD_ONLY_TEXT },
			lot: { [MODULE_FILE]: OLD_AND_FRESH_TEXT },
			expected: undefined,
		}
	}

	const CASES: Record<string, EvidenceCase> = {
		'V1: an overlaid file reached only by an import type, reading a name the lot adds → none':
			reachedBy({
				test: IMPORT_TYPE_ONLY_TEST_TEXT,
				overlaidFile: TYPES_FILE,
				overlaidText: TYPES_READING_FRESH_TEXT,
			}),
		'V2: an overlaid file reached only by an export type from → none': reachedBy({
			test: EXPORT_TYPE_FROM_TEST_TEXT,
			overlaidFile: TYPES_FILE,
			overlaidText: TYPES_READING_FRESH_TEXT,
		}),
		'V3: an overlaid file that is only mocked, never loaded → none': reachedBy({
			test: MOCKED_HELPER_TEST_TEXT,
			overlaidFile: HELPER_FILE,
			overlaidText: HELPER_READING_FRESH_TEXT,
		}),
		'V5: an overlaid file reached by a dynamic import(), an import type of a second overlaid file → the imported file only':
			{
				files: { [TEST_FILE]: DYNAMIC_IMPORT_AND_TYPE_ONLY_TEST_TEXT },
				overlaid: {
					[HELPER_FILE]: HELPER_READING_FRESH_TEXT,
					[TYPE_ONLY_FILE]: TYPES_READING_FRESH_TEXT,
				},
				targets: [MODULE_FILE],
				base: { [MODULE_FILE]: OLD_ONLY_TEXT },
				lot: { [MODULE_FILE]: OLD_AND_FRESH_TEXT },
				expected: [
					{ file: HELPER_FILE, target: MODULE_FILE, names: ['fresh'], entirelyNew: false },
				],
			},
		'V4: an overlaid file reached by a value import, an import type of a second overlaid file → the value-imported file only':
			{
				files: { [TEST_FILE]: VALUE_IMPORT_AND_TYPE_ONLY_TEST_TEXT },
				overlaid: {
					[TYPES_FILE]: VALUE_EXPORT_READING_FRESH_TEXT,
					[TYPE_ONLY_FILE]: TYPES_READING_FRESH_TEXT,
				},
				targets: [MODULE_FILE],
				base: { [MODULE_FILE]: OLD_ONLY_TEXT },
				lot: { [MODULE_FILE]: OLD_AND_FRESH_TEXT },
				expected: [{ file: TYPES_FILE, target: MODULE_FILE, names: ['fresh'], entirelyNew: false }],
			},
	}

	it.each(Object.entries(CASES))('%s', (_name, fixture) => {
		expect(evidenceOfCase(fixture)).toEqual(fixture.expected)
	})
})

describe('createBaseRunEvidenceReader: an unreadable target', () => {
	const folders: string[] = []
	afterEach(() => {
		for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
	})

	function scratchOf(files: Record<string, string>): string {
		const folder = mkdtempSync(join(tmpdir(), 'evidence-reader-'))
		folders.push(folder)
		for (const [file, text] of Object.entries(files)) {
			mkdirSync(dirname(join(folder, file)), { recursive: true })
			writeFileSync(join(folder, file), text)
		}
		return folder
	}

	it('U1: a modified target that is a directory in the lot tree, a read of a name the base lacks → no evidence, no throw', () => {
		const folder = scratchOf({ [MODULE_FILE]: OLD_ONLY_TEXT, [TEST_FILE]: READS_FRESH_TEST_TEXT })
		const root = scratchOf({})
		mkdirSync(join(root, MODULE_FILE), { recursive: true })
		const evidenceOf = createBaseRunEvidenceReader({
			root,
			folder,
			presence: { base: 'HEAD', paths: new Map([[MODULE_FILE, { state: 'modified' }]]) },
			declaration: declarationOfManifest({}),
			overlay: { write: [], remove: [] },
		})

		expect(() => evidenceOf(TEST_FILE)).not.toThrow()
		expect(evidenceOf(TEST_FILE)).toBeUndefined()
	})

	it('U2: a modified target that is a directory in the base copy, a read of a name the base lacks → no evidence, no throw', () => {
		const folder = scratchOf({ [TEST_FILE]: READS_FRESH_TEST_TEXT })
		mkdirSync(join(folder, MODULE_FILE), { recursive: true })
		const root = scratchOf({ [MODULE_FILE]: OLD_AND_FRESH_TEXT })
		const evidenceOf = createBaseRunEvidenceReader({
			root,
			folder,
			presence: { base: 'HEAD', paths: new Map([[MODULE_FILE, { state: 'modified' }]]) },
			declaration: declarationOfManifest({}),
			overlay: { write: [], remove: [] },
		})

		expect(() => evidenceOf(TEST_FILE)).not.toThrow()
		expect(evidenceOf(TEST_FILE)).toBeUndefined()
	})
})
