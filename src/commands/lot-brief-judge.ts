/** The judge of a new brief of a started lot, shared by every verb that writes one. */
import { briefTextFaults, checkBriefFields } from '../lib/store/brief.ts'
import { entryPathsOf, isMoving, judgedMovesOf } from './lot-brief-moves.ts'

import type { LotStatusRefusal } from '../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { JudgedBrief, JudgeNewBriefParams } from './lot-brief-judge.types.ts'

/**
 * Judges a new brief of a started lot, in this order: the field checks of a rewrite, the start's public-text checks
 * (`briefTextFaults`, its first fault), then its path moves when it makes any. The refusal is bare: the caller adds
 * its verb and tail.
 *
 * @intent judge a changed brief the same way for every verb that writes one
 * @internal
 */
export function judgeNewBrief(params: JudgeNewBriefParams): JudgedBrief {
	const fields = checkBriefFields({ value: params.next, rules: 'rewrite' })
	const { brief } = fields
	if (brief === undefined) return { refusal: faultTextOf(fields.refused[0]) }
	const [textFault] = briefTextFaults({ brief, root: params.root, ids: params.ids })
	if (textFault !== undefined) return { refusal: faultTextOf(textFault) }
	const before = entryPathsOf((params.old as Record<string, unknown> | null)?.lots)
	const after = brief.lots
	if (!isMoving({ before, after })) return { brief, moves: [] }
	const judged = judgedMovesOf({
		lot: params.lot,
		before,
		after,
		scope: params.scope,
		committed: params.committed,
	})
	return 'refusal' in judged ? judged : { brief, moves: judged.moves }
}

// dialecte-allow duplicate-read: words one fault already found, where the checks of a brief find them
/** The text of a brief fault: its detail, led by its field unless the detail names it already. */
function faultTextOf(fault: LotStatusRefusal): string {
	return fault.detail.startsWith(fault.field) ? fault.detail : `${fault.field}: ${fault.detail}`
}
