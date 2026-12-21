import { frozenHashOf } from './case-status.ts'
import { isDataDependency } from './data-dependency.ts'
import {
	ACCEPTED_ONLY_HELPER_NOTE,
	ACCEPTED_ONLY_HELPER_ROUTE,
	NOT_FROZEN_NOTE,
	NOT_FROZEN_UNNAMED,
} from './route-notes.constants.ts'
import { caseLabel } from './select-cases.ts'
import { isTestFile } from './tdd-files.ts'
import { PROOF_KINDS } from './tdd.constants.ts'

import type {
	AcceptedOnlyHelperLinesParams,
	AcceptedOnlyHelpersParams,
	NotFrozenNoteParams,
} from './route-notes.types.ts'
import type { TddReceipt } from './tdd.types.ts'

/**
 * The note of a case that reads "test edited after red" though nobody edited its file or its call: its file is not
 * frozen at these bytes (the red that judged it refused a sibling). Undefined when the case is really edited.
 */
export function notFrozenNoteOf(params: NotFrozenNoteParams): string | undefined {
	const { ledger, testCase, testFileHash, caseHash, status, counting } = params
	if (status !== 'test edited after red') return undefined
	const proof = [...counting].reverse().find((receipt) => PROOF_KINDS.includes(receipt.kind))
	if (proof === undefined) return undefined
	if (proof.testFileHash !== testFileHash || proof.caseHash !== caseHash) return undefined
	if (frozenHashOf({ ledger, file: testCase.file }) === testFileHash) return undefined
	const refused = ledger.entries
		.filter(
			(entry): entry is TddReceipt =>
				entry.kind === 'refused' && entry.file === testCase.file && entry.at === proof.at,
		)
		.map((entry) => caseLabel({ file: entry.file, name: entry.name, project: entry.project }))
	return NOT_FROZEN_NOTE.replace('{refused}', () =>
		refused.length ? refused.join(', ') : NOT_FROZEN_UNNAMED,
	)
}

/** The text of a helper's route, `{helper}` filled. */
function helperRouteOf(params: { helper: string }): string {
	return ACCEPTED_ONLY_HELPER_ROUTE.replaceAll('{helper}', () => params.helper)
}

/** The note a case line of a dependent file shows of one such helper. */
export function helperNoteOf(params: { helper: string }): string {
	return ACCEPTED_ONLY_HELPER_NOTE.replace('{helper}', () => params.helper).replace('{route}', () =>
		helperRouteOf(params),
	)
}

/**
 * The code helpers, in `unfrozen` order, that only accepted or unchanged cases depend on (none freezes them): not a
 * test file, not data, depended on by a changed test file, and every changed test file depending on it holds at least
 * one kind and only accepted or unchanged ones.
 */
export function acceptedOnlyHelpersOf(params: AcceptedOnlyHelpersParams): string[] {
	const { root, unfrozen, files, dependenciesOf } = params
	return unfrozen.filter(function isAcceptedOnly(helper): boolean {
		if (isTestFile({ root, file: helper }) || isDataDependency(helper)) return false
		const dependents = files.filter((file) => dependenciesOf(file.file).includes(helper))
		return (
			dependents.length > 0 &&
			dependents.every(
				(file) =>
					file.kinds.length > 0 &&
					file.kinds.every((kind) => kind === 'accepted' || kind === 'unchanged'),
			)
		)
	})
}

/** The gate's line of each unfrozen helper a case line notes, read back from the notes, said once. */
export function acceptedOnlyHelperLinesOf(params: AcceptedOnlyHelperLinesParams): string[] {
	const notes = params.cases.flatMap((line) => line.notes ?? [])
	return [
		...new Set(
			params.unfrozen.flatMap((helper) => {
				const note = helperNoteOf({ helper })
				return notes.includes(note) ? [note] : []
			}),
		),
	]
}
