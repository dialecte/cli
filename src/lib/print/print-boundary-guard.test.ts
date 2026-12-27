/**
 * The one writer (P1.5): no production file of `src/` prints with a console method or writes a stream itself,
 * outside the print module and the exceptions of the guard's table (each with its reason). The scanner is checked on
 * sample lines in the same case, so a scanner that flags nothing cannot pass for an empty report.
 * @guard
 */
import { join } from 'node:path'

import { WRITER_EXCEPTIONS } from '../../../test/print-boundary-scan.constants.ts'
import { guardReportOf } from '../../../test/print-boundary-scan.ts'
import { SOURCE_TREE_SCAN_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'

import { describe, expect, it } from 'vitest'

const PACKAGE_ROOT = join(import.meta.dirname, '..', '..', '..')

describe('the print boundary guard', () => {
	it(
		'every production file of src -> none writes standard output or error outside the print module and the listed exceptions',
		{ timeout: SOURCE_TREE_SCAN_CASE_TIMEOUT },
		() => {
			expect(guardReportOf(PACKAGE_ROOT)).toEqual({
				offenders: [],
				staleExceptions: [],
				scannerMisses: [],
			})
		},
	)

	it("the runner's scripted agent -> a listed writer exception with its reason", () => {
		expect(
			WRITER_EXCEPTIONS.filter((exception) => exception.path.includes('fake-acp-agent')),
		).toEqual([
			{
				path: 'src/factory/runner/__tests__/fake-acp-agent.ts',
				reason: 'test double: speaks ndjson on its own stdio',
			},
		])
	})
})
