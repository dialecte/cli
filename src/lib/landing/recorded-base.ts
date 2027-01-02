/** The branch a lot lands on is a fact of its record, written at `lot start`. */
import { basename, dirname, join } from 'node:path'

import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readIdentity } from '../store/identity.ts'
import { readStack } from '../store/stack.ts'
import { RECORD_DAMAGE_REASONS } from '../store/store.constants.ts'
import {
	OLDER_RECORD_BASE_REFS,
	RECORDED_BASE_REFUSALS,
	STACK_CYCLE_DAMAGE,
} from './recorded-base.constants.ts'

import type { RecordedBase } from './recorded-base.types.ts'

/**
 * The base the record of the lot in `lotFolder` names: its branch; for an older stacked record its parent's branch
 * (with the lot's own cut); else that of an older record cut from `main` or `master`. Any other record names none,
 * since its ref may be a parent's branch.
 *
 * @intent tell which branch a lot lands on without asking the lot's own settings
 * @internal
 */
// dialecte-allow duplicate-read: reads the branch a lot lands on, not the risk paths of its base
export function recordedBaseOf(params: { lotFolder: string }): RecordedBase {
	return baseOnStack({ lotFolder: params.lotFolder, above: new Set() })
}

/** `recordedBaseOf` of a lot, `above` the folders of the lots stacked on it that already led here. */
function baseOnStack(params: { lotFolder: string; above: ReadonlySet<string> }): RecordedBase {
	const identity = readIdentity({ lotFolder: params.lotFolder })
	const lot = basename(params.lotFolder)
	if (identity === undefined || !isRecordedBaseShape(identity.base))
		return damagedOf({ lot, reason: RECORD_DAMAGE_REASONS.identityUnreadable })
	const { ref, commit, branch } = identity.base
	if (branch !== undefined) return { branch, commit }
	// the stack is read before the ref: an older stacked record's ref is its parent's branch, whatever it reads
	const stack = readStack({ lotFolder: params.lotFolder })
	if (stack !== undefined && 'damage' in stack) return damagedOf({ lot, reason: stack.damage })
	if (stack !== undefined) {
		const above = new Set([...params.above, params.lotFolder])
		const parentFolder = join(dirname(params.lotFolder), stack.parent)
		if (above.has(parentFolder)) return damagedOf({ lot, reason: STACK_CYCLE_DAMAGE })
		const parent = baseOnStack({ lotFolder: parentFolder, above })
		return 'refusal' in parent ? parent : { branch: parent.branch, commit }
	}
	const older = OLDER_RECORD_BASE_REFS[ref]
	if (older !== undefined) return { branch: older, commit }
	return {
		refusal: fillMessage({ template: RECORDED_BASE_REFUSALS.unnamed, values: { lot, ref } }),
	}
}

/** Whether a record's base holds a ref and a commit, and no branch or a named one. */
function isRecordedBaseShape(base: unknown): boolean {
	if (typeof base !== 'object' || base === null) return false
	const { ref, commit, branch } = base as Record<string, unknown>
	if (typeof ref !== 'string' || typeof commit !== 'string') return false
	return branch === undefined || (typeof branch === 'string' && branch !== '')
}

function damagedOf(params: { lot: string; reason: string }): RecordedBase {
	return { refusal: fillMessage({ template: RECORDED_BASE_REFUSALS.unread, values: params }) }
}
