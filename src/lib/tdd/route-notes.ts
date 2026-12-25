import { isDataDependency } from './data-dependency.ts'
import { ACCEPTED_ONLY_HELPER_NOTE, ACCEPTED_ONLY_HELPER_ROUTE } from './route-notes.constants.ts'
import { isTestFile } from './tdd-files.ts'

import type {
	AcceptedOnlyHelperLinesParams,
	AcceptedOnlyHelpersParams,
} from './route-notes.types.ts'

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
