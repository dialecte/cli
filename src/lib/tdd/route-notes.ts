import { isDataDependency } from './data-dependency.ts'
import {
	ACCEPTED_ONLY_HELPER_NOTE,
	ACCEPTED_ONLY_HELPER_ROUTE,
	NAMED_RED_REVISED_NOTE,
	NAMED_RED_UNNAMED_NOTE,
} from './route-notes.constants.ts'
import { isTestFile } from './tdd-files.ts'

import type {
	AcceptedOnlyHelperLinesParams,
	AcceptedOnlyHelpersParams,
	HelperOutsideRun,
	HelpersOutsideRunParams,
	UnfrozenHelpersNoteParams,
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

/**
 * The unfrozen helpers, in `unfrozen` order, that a changed test file outside the run depends on, each with those
 * files; a test file is no helper.
 */
export function helpersOutsideRunOf(params: HelpersOutsideRunParams): HelperOutsideRun[] {
	const { root, unfrozen, files, inRun, dependenciesOf } = params
	return unfrozen.flatMap(function outsideOf(file): HelperOutsideRun[] {
		if (isTestFile({ root, file })) return []
		const outside = files.filter(
			(testFile) => !inRun(testFile) && dependenciesOf(testFile).includes(file),
		)
		return outside.length ? [{ file, outside }] : []
	})
}

/**
 * The note of a named red for the helpers it leaves out: one line for those a counting `revised` entry names, then,
 * in a lot only (`lot revised` needs one), one line for each of the others. Undefined when there is none to say.
 */
export function unfrozenHelpersNoteOf(params: UnfrozenHelpersNoteParams): string | undefined {
	const { named, unnamed, inLot } = params
	const lines = [
		...(named.length ? [NAMED_RED_REVISED_NOTE.replace('{helpers}', () => named.join(', '))] : []),
		...(inLot
			? unnamed.map((helper) => NAMED_RED_UNNAMED_NOTE.replaceAll('{helper}', () => helper))
			: []),
	]
	return lines.length ? lines.join('\n') : undefined
}
