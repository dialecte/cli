/**
 * Scratch packages for the tests of a red run freezing the data fixtures of accepted cases: a vitest package whose
 * committed state is `committed`, then test files and fixtures written in the working tree. When cases are accepted
 * the package is a real lot's worktree and each accept is a person's, signed through `lot accept --by` from the main
 * checkout (an accept counts only with its store evidence, design LEH-SKW A1).
 */
import { rebuiltLot } from './carry-tdd-workspace.ts'
import { CARRY_NOW } from './carry-workspace.constants.ts'
import { writeFiles } from './scratch-repository.ts'
import { createVitestPackage } from './scratch-vitest-package.ts'
import { ACCEPT_REASON, READER_SUITE, READER_TITLE } from './tdd-bugs-data-fixtures.constants.ts'
import { personAcceptIn } from './tdd-store-lot-package.ts'

import type { DataFixturePackage, ReaderTestParts } from './tdd-bugs-data-fixtures.types.ts'

/** The text of a test file with one case reading what `parts` import and asserting `parts.assertions`. */
export function readerTestText(parts: ReaderTestParts): string {
	return [
		...parts.imports,
		"import { describe, expect, it } from 'vitest'",
		`describe('${READER_SUITE}', () => {`,
		`\tit('${READER_TITLE}', () => {`,
		...(parts.setup ?? []).map((line) => `\t\t${line}`),
		...parts.assertions.map((line) => `\t\t${line}`),
		'\t})',
		'})',
		'',
	].join('\n')
}

/**
 * A vitest package committing `committed`, then `written` in the working tree (new or changed files). When
 * `accepted` is given, the package is the worktree of a real lot whose base commits `committed`, and a person
 * accepts each case from the main checkout (`lot accept <case> <reason> --by <person> --lot <lot>`), before any red.
 * The package root, and the exit codes of the accepts that were refused (a case asserts none).
 */
export async function createDataFixturePackage(params: {
	committed?: Record<string, string>
	written: Record<string, string>
	accepted?: string[]
}): Promise<DataFixturePackage> {
	if (!params.accepted) {
		const root = createVitestPackage({ files: params.committed ?? {} })
		writeFiles({ root, files: params.written })
		return { root, refusedAccepts: [] }
	}
	const lot = await rebuiltLot({
		committed: params.committed ?? {},
		source: { canned: true },
		rebuilt: params.written,
		from: false,
	})
	const exitCodes: number[] = []
	for (const testCase of params.accepted) {
		const exitCode = await personAcceptIn({
			lot,
			testCase,
			reason: ACCEPT_REASON,
			now: CARRY_NOW,
		})
		exitCodes.push(exitCode)
	}
	return { root: lot.worktree, refusedAccepts: exitCodes.filter((code) => code !== 0) }
}
