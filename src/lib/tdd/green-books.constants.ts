import { FILE_OPEN_ORPHANED } from './file-freeze.constants.ts'
import { FROZEN_AFTER_RED } from './tdd.constants.ts'

import type { GreenBalanceReason } from './green-books.types.ts'

/** The routes of a red whose test code is gone, shared by the texts that name them. */
const GONE_ROUTES_TEMPLATE =
	'record its new name with `lot moved <old> <new> <reason>` and run `tdd red`, or, when its red was earned by a wrong test form and the case was dropped, a person retires it: `lot gone <case> <reason> --by <person> --lot <lot>`'

/** The detail of a `refused` line the green books print for a red-receipted case the run gave no verdict, by reason. */
export const GREEN_BALANCE_REASONS = {
	notRun:
		'it ran no test: its file failed to load, or it was skipped; fix the load, then `tdd green`',
	leftFile: `its file no longer holds it, so its red has no green: put it back, or ${GONE_ROUTES_TEMPLATE}`,
	leftChange: `its file is no longer part of the change (deleted, or restored to the base's text), so its red has no green: restore the file as its red froze it, or ${GONE_ROUTES_TEMPLATE}`,
	projectNotRun:
		"its project does not run its file (the package's vitest projects): restore that project's run, then `tdd green`",
} as const

/** The detail of a `refused` line, by the reason: the one mapping from a reason to its text. */
export const GREEN_BALANCE_DETAILS: Record<GreenBalanceReason, string> = {
	'not-run': GREEN_BALANCE_REASONS.notRun,
	'left-file': GREEN_BALANCE_REASONS.leftFile,
	'left-change': GREEN_BALANCE_REASONS.leftChange,
	'project-not-run': GREEN_BALANCE_REASONS.projectNotRun,
	'file-changed': FROZEN_AFTER_RED,
	'file-open': FILE_OPEN_ORPHANED,
}
