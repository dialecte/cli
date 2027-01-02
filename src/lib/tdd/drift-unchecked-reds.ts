/**
 * The reds of a lot taken with production not checked, read from the ledger of the whole worktree: a case is listed
 * while its package's last red that counts holds why it was not checked.
 */
import { posix } from 'node:path'

import { ownLotFolderOf } from '../design/design-gate.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { caseLabel } from './case-id.ts'
import { isRollbackReceipt } from './counting-receipts.ts'
import { DRIFT_UNCHECKED_REDS_LINES } from './drift-unchecked-reds.constants.ts'
import { readRetiredReds, retiredCutOf } from './retired-reds.ts'
import { readLedger } from './tdd-files.ts'

import type { RetiredRed } from './retired-reds.types.ts'
import type { TddReceipt } from './tdd.types.ts'

/**
 * The line listing those cases, each under its package folder with its mark; undefined when none is, and when the
 * ledger cannot be read (its readers say that themselves).
 */
export function driftUncheckedLineOf(params: { worktree: string }): string | undefined {
	try {
		return listedLineOf(params)
	} catch {
		return undefined
	}
}

function listedLineOf(params: { worktree: string }): string | undefined {
	const ledger = readLedger(params.worktree)
	if ('failure' in ledger) return undefined
	const listed = [...lastRedsOf({ worktree: params.worktree, entries: ledger.entries })].flatMap(
		([label, mark]) =>
			mark === undefined
				? []
				: [
						fillMessage({
							template: DRIFT_UNCHECKED_REDS_LINES.case,
							values: { case: label, mark },
						}),
					],
	)
	if (listed.length === 0) return undefined
	const values = {
		count: String(listed.length),
		cases: listed.join(DRIFT_UNCHECKED_REDS_LINES.separator),
	}
	return fillMessage({ template: DRIFT_UNCHECKED_REDS_LINES.line, values })
}

/** The mark of the last red of each case of each package that is neither voided nor flagged rollback. */
// dialecte-allow duplicate-read: lastRedReceiptOf answers one case of one package; this reads every package's cases at once
function lastRedsOf(params: {
	worktree: string
	entries: readonly (TddReceipt | { kind: 'freeze' })[]
}): Map<string, string | undefined> {
	const { worktree, entries } = params
	const lotFolder = ownLotFolderOf({ cwd: worktree })
	const retiredByPackage = new Map<string, RetiredRed[]>()
	/** The retirements of one package, read once. */
	function retiredOf(folder: string): RetiredRed[] {
		const retired = retiredByPackage.get(folder) ?? readRetiredReds({ lotFolder, package: folder })
		retiredByPackage.set(folder, retired)
		return retired
	}
	const marks = new Map<string, string | undefined>()
	for (const entry of entries) {
		if (entry.kind !== 'red' || isRollbackReceipt(entry)) continue
		const folder = entry.package ?? ''
		const cut = retiredCutOf({ retired: retiredOf(folder), testCase: entry })
		if (cut !== undefined && entry.at <= cut) continue
		const label = caseLabel({ ...entry, file: posix.join(folder, entry.file) })
		marks.set(label, entry.driftUnchecked)
	}
	return marks
}
