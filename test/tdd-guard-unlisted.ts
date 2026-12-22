/**
 * The packages and reads of the guard rows: `dep` proven (red on its stub, then green) behind a guard G in file H, and
 * the lines of a red run that are rollback refusals.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { fillMessage } from '../src/lib/knowledge/standard/fill-message.ts'
import { ROLLBACK_REFUSAL_PREFIX, ROLLBACK_REFUSALS } from '../src/lib/tdd/tdd.constants.ts'
import { tddIn } from './carry-tdd-workspace.ts'
import { TDD_NOW } from './carry-workspace.constants.ts'
import { writeFiles } from './scratch-repository.ts'
import { createVitestPackage } from './scratch-vitest-package.ts'
import {
	DEP_FILE,
	DEP_IMPLEMENTED,
	DEP_STUB,
	G_CALL,
	H_FILE,
	OTHER_FILE,
	OTHER_PRODUCTION_FILE,
	OTHER_STUB,
	OTHER_TEST_TEXT,
} from './tdd-guard-unlisted.constants.ts'

/** H's text: the cases `calls`, importing `dep` (production the other file never imports). */
export function hTextOf(calls: string[]): string {
	return [
		"import { dep } from './dep.ts'",
		"import { expect, it } from 'vitest'",
		...calls,
		'',
	].join('\n')
}

/** The rollback refusal lines of a red run, as printed. */
export function rollbackLinesOf(output: string): string[] {
	return output.split('\n').filter((line) => line.startsWith(ROLLBACK_REFUSAL_PREFIX))
}

/** The line `ROLLBACK_REFUSALS.guard` makes for the guard `label`, green at the tdd time of the rows. */
export function guardRefusalOf(label: string): string {
	return fillMessage({
		template: ROLLBACK_REFUSALS.guard,
		values: { case: label, at: TDD_NOW.toISOString() },
	})
}

/** A package whose H holds G, proven: red on the stub of `dep`, then green on its implementation. */
export async function provenGuardPackage(params: {
	files?: Record<string, string>
}): Promise<string> {
	const root = createVitestPackage({ files: params.files })
	writeFiles({ root, files: { [DEP_FILE]: DEP_STUB, [H_FILE]: hTextOf([G_CALL]) } })
	await tddIn({ cwd: root, argv: ['red'] })
	writeFileSync(join(root, DEP_FILE), DEP_IMPLEMENTED)
	await tddIn({ cwd: root, argv: ['green'] })
	return root
}

/** The other file, a red on its own stub: what the row's `tdd red` is asked for. */
export function writeOtherRed(root: string): void {
	writeFiles({
		root,
		files: { [OTHER_PRODUCTION_FILE]: OTHER_STUB, [OTHER_FILE]: OTHER_TEST_TEXT },
	})
}
