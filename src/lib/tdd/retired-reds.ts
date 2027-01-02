/**
 * The retirements of a lot: the red of a case a person retired (`lot gone`, the case left its test file) or voided
 * (`lot voided`, the case is still in it), never counted, never carried. The lot store's `retirements.jsonl` is
 * read and appended here, never rewritten.
 */
import { join } from 'node:path'

import { ownLotFolderOf } from '../design/design-gate.ts'
import { readPackagePrefix } from '../package-path.ts'
import { appendStoreLine, readStoreLines } from '../store/store-lines.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { caseLabel } from './case-id.ts'
import { RETIRED_STORE_KIND } from './retired-reds.constants.ts'

import type { RetiredRed, RetiredRedLine } from './retired-reds.types.ts'
import type { TddLedger, TddReceipt, TestCaseId } from './tdd.types.ts'

/** The retirements of `package` in a lot folder, oldest first; none without the file. A torn line, another kind is skipped. */
export function readRetiredReds(params: {
	lotFolder: string | undefined
	package: string
}): RetiredRed[] {
	if (params.lotFolder === undefined) return []
	return retiredRedsIn({
		file: join(params.lotFolder, STORE_FILES.retirements),
		package: params.package,
	})
}

/** The retirements of `package` in the retirements file `file`, as `readRetiredReds` reads a lot folder's. */
export function retiredRedsIn(params: { file: string; package: string }): RetiredRed[] {
	return readStoreLines<RetiredRedLine>({ file: params.file })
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

/** One line appended to the lot store's `retirements.jsonl`, in one write. */
export function appendRetiredLine(params: { lotFolder: string; line: RetiredRedLine }): void {
	appendStoreLine({ file: join(params.lotFolder, STORE_FILES.retirements), line: params.line })
}

/**
 * The earlier titles of a moved case, nearest first, up to the first one a person retired: that title itself stays a
 * source (a red taken after its retirement moves on), none behind it does.
 */
export function sourcesUpToRetired<Source extends { from: TestCaseId }>(params: {
	sources: readonly Source[]
	retired: readonly RetiredRed[]
}): Source[] {
	const { sources, retired } = params
	const first = sources.findIndex(
		(source) => retiredCutOf({ retired, testCase: source.from }) !== undefined,
	)
	return first === -1 ? [...sources] : sources.slice(0, first + 1)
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

/** The receipt is at or before the cut of its case: a person retired or voided it. */
export function isRetiredReceipt(params: {
	retired: readonly RetiredRed[]
	receipt: TddReceipt
}): boolean {
	const { retired, receipt } = params
	const cut = retiredCutOf({ retired, testCase: receipt })
	return cut !== undefined && receipt.at <= cut
}

/**
 * The ledger as a judging reader takes it: less every receipt a retirement names, its freezes and its recorded
 * production states kept.
 */
export function withoutRetired(params: {
	ledger: TddLedger
	retired: readonly RetiredRed[]
}): TddLedger {
	const { ledger, retired } = params
	if (retired.length === 0) return ledger
	return {
		...ledger,
		entries: ledger.entries.filter(
			(entry) => entry.kind === 'freeze' || !isRetiredReceipt({ retired, receipt: entry }),
		),
	}
}
