/**
 * The retirements of a lot: the red of a case that left its test file, retired by a person (never counted, never
 * carried). The lot store's `retirements.jsonl` is read and appended here, never rewritten.
 */
import { join } from 'node:path'

import { ownLotFolderOf } from '../design/design-gate.ts'
import { readPackagePrefix } from '../package-path.ts'
import { appendStoreLine, readStoreLines } from '../store/store-lines.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { RETIRED_STORE_KIND } from './retired-reds.constants.ts'
import { caseLabel } from './select-cases.ts'

import type { RetiredRed, RetiredRedLine } from './retired-reds.types.ts'
import type { TestCaseId } from './tdd.types.ts'

/** The retirements of `package` in a lot folder, oldest first; none without the file. A torn line, another kind is skipped. */
export function readRetiredReds(params: {
	lotFolder: string | undefined
	package: string
}): RetiredRed[] {
	if (params.lotFolder === undefined) return []
	return readStoreLines<RetiredRedLine>({
		file: join(params.lotFolder, STORE_FILES.retirements),
	})
		.filter(
			(line) =>
				line.kind === RETIRED_STORE_KIND &&
				line.package === params.package &&
				typeof line.case === 'string' &&
				typeof line.through === 'string',
		)
		.map(function retiredOf(line): RetiredRed {
			return {
				case: line.case,
				redAt: line.redAt,
				through: line.through,
				reason: line.reason,
				by: line.by,
				at: line.at,
			}
		})
}

/** The retirements of the lot whose worktree holds `root`: its own lot folder and package prefix. */
export function readRetiredRedsOf(params: { root: string }): RetiredRed[] {
	return readRetiredReds({
		lotFolder: ownLotFolderOf({ cwd: params.root }),
		package: readPackagePrefix({ root: params.root }),
	})
}

// dialecte-allow duplicate-read: appends to the lot store's retirements.jsonl, a file of its own, not accepts.jsonl
/** One line appended to the lot store's `retirements.jsonl`, in one write. */
export function appendRetiredLine(params: { lotFolder: string; line: RetiredRedLine }): void {
	appendStoreLine({ file: join(params.lotFolder, STORE_FILES.retirements), line: params.line })
}

/** The cut of a case: the latest `through` of its retirements; undefined when none retires it. */
export function retiredCutOf(params: {
	retired: readonly RetiredRed[]
	testCase: TestCaseId
}): string | undefined {
	const label = caseLabel(params.testCase)
	return params.retired
		.filter((retired) => retired.case === label)
		.map((retired) => retired.through)
		.reduce<string | undefined>(
			(latest, through) => (latest === undefined || through > latest ? through : latest),
			undefined,
		)
}
