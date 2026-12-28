/** The watch on what git and npm load in a worktree across one print run. */
import { filledOf } from '../station/template-fill.ts'
import {
	CHANGE_DETAIL,
	CHANGE_LINE,
	MORE_CHANGES,
	SHOWN_CHANGE_LIMIT,
	UNREAD_DETAIL,
} from './fingerprint-watch.constants.ts'

import type { StationRunRefusal } from '../station/station-run.types.ts'

type Fingerprint = ReadonlyMap<string, string>

/** Reads the worktree once and answers the refusal of that reading, or what compares a second reading with it. */
export function fingerprintWatchOf(params: {
	worktree: string
	deps: {
		fingerprintAt(params: { worktree: string }): Fingerprint | StationRunRefusal
		out(line: string): void
	}
}): StationRunRefusal | { change(): string | undefined; say(): void } {
	const { worktree, deps } = params
	const before = deps.fingerprintAt({ worktree })
	if ('refusal' in before) return before
	let second: { detail: string | undefined } | undefined
	let said = false

	/** Reads again on the first call only; the detail of what differs, or undefined. */
	function change(): string | undefined {
		second ??= {
			detail: detailOf({ before: before as Fingerprint, after: deps.fingerprintAt({ worktree }) }),
		}
		return second.detail
	}

	/** Says the change once; a failing `out` is swallowed, the end of the run must still be written. */
	function say(): void {
		const detail = change()
		if (detail === undefined || said) return
		said = true
		try {
			deps.out(filledOf({ template: CHANGE_LINE, values: { detail } }))
		} catch {
			// nowhere left to say it: the recorded end still has to be written
		}
	}

	return { change, say }
}

function detailOf(params: {
	before: Fingerprint
	after: Fingerprint | StationRunRefusal
}): string | undefined {
	const { before, after } = params
	if ('refusal' in after) return filledOf({ template: UNREAD_DETAIL, values: { line: after.line } })
	const names = [...new Set([...before.keys(), ...after.keys()])]
		.filter((name) => before.get(name) !== after.get(name))
		.sort()
	if (names.length === 0) return undefined
	const shown = names.slice(0, SHOWN_CHANGE_LIMIT).join(', ')
	const count = names.length - SHOWN_CHANGE_LIMIT
	const more = count > 0 ? filledOf({ template: MORE_CHANGES, values: { count } }) : ''
	return filledOf({ template: CHANGE_DETAIL, values: { names: `${shown}${more}` } })
}
