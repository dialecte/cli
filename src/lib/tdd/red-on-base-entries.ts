/**
 * The `revised` entries a red on the base used (design RDB-1a D3): computed by the readers from the cases' flags and
 * dependency lists, as a red run on the base writes no `revised` mark on the freeze.
 */
import { entryNamesCase, entryNamesFile } from './lot-declaration.ts'
import { RED_ON_BASE_FLAG } from './tdd.constants.ts'

import type { CaseStatusLine, LotCaseEntry } from './tdd.types.ts'

/**
 * The entry names a case whose red was judged on the base (the exact entry), or the test file of such a case (a file
 * or glob entry), or a test-code file such a case's file depends on.
 *
 * @intent tell whether a red on the base used a `revised` entry
 */
export function namesRedOnBaseCase(params: {
	entry: LotCaseEntry
	lines: readonly CaseStatusLine[]
}): boolean {
	const { entry } = params
	return params.lines
		.filter((line) => line.flags?.includes(RED_ON_BASE_FLAG))
		.some(
			(line) =>
				entryNamesCase({ entry: entry.case, testCase: line, list: 'revised' }) ||
				(line.dependencies ?? []).some((file) => entryNamesFile({ entry: entry.case, file })),
		)
}
