import { createHash } from 'node:crypto'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { errorTextOf } from '../error-reason.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readIdentity } from './identity.ts'
import { replaceWhole } from './publish.ts'
import { NEXT_BRIEF_SUFFIX, STORE_FILES } from './store.constants.ts'
import { appendTransition, readTransitions } from './transitions.ts'
import { withRecordLock } from './update-record.ts'
import { BRIEF_CHANGED_REFUSAL } from './write-brief.constants.ts'

import type { WriteBriefOutcome, WriteBriefParams } from './write-brief.types.ts'

/**
 * Replaces the lot's stored brief inside one hold of the lot folder's record lock: finishes a recorded write that
 * was stopped, reads the brief, asks `next` for the new text, writes it beside the stored one (`brief.json.next`),
 * appends the `brief` transition, then moves it into place. A transition that cannot be written takes the next
 * brief back: nothing changed. A call stopped after its transition leaves the old brief and its pending next one,
 * which the damage check reads as consistent and the next write puts in place.
 *
 * @intent write a changed brief and its transition under the lot's record lock
 * @internal
 */
export function writeBrief(params: WriteBriefParams): WriteBriefOutcome {
	const { lotFolder } = params
	const briefPath = join(lotFolder, STORE_FILES.brief)
	const held = withRecordLock({
		path: briefPath,
		lockFolder: lotFolder,
		run: function writeInHold(): WriteBriefOutcome {
			const nextPath = `${briefPath}${NEXT_BRIEF_SUFFIX}`
			finishStoppedWrite({ lotFolder, briefPath, nextPath })
			const oldText = readFileSync(briefPath, 'utf8')
			if (params.judged !== undefined && params.judged !== oldText) {
				return {
					refused: fillMessage({
						template: BRIEF_CHANGED_REFUSAL,
						values: { lot: basename(lotFolder) },
					}),
					by: 'changed',
				}
			}
			const answer = params.next({ text: oldText })
			if ('refuse' in answer) return { refused: answer.refuse, by: 'update' }
			writeFileSync(nextPath, answer.text)
			try {
				recordBriefTransition({ ...params, oldText, newText: answer.text })
			} catch (error) {
				rmSync(nextPath, { force: true })
				return { refused: errorTextOf(error), by: 'transition' }
			}
			replaceWhole({ path: briefPath, text: answer.text })
			rmSync(nextPath, { force: true })
			return { written: answer.text }
		},
	})
	return 'refused' in held ? { refused: held.refused, by: 'lock' } : held.ran
}

/**
 * Puts a pending next brief in place when the last `brief` transition recorded it: its write stopped after the
 * transition. Any other pending file was never recorded and is left to be overwritten.
 */
function finishStoppedWrite(params: {
	lotFolder: string
	briefPath: string
	nextPath: string
}): void {
	if (!existsSync(params.nextPath)) return
	const pending = readFileSync(params.nextPath, 'utf8')
	const recorded = readTransitions({ lotFolder: params.lotFolder })
		.filter((transition) => transition.brief !== undefined)
		.at(-1)
	if (recorded?.brief?.to !== sha256(pending)) return
	replaceWhole({ path: params.briefPath, text: pending })
	rmSync(params.nextPath, { force: true })
}

/** The `brief` transition: the last one's state and position kept, the old and new hashes, who and why. */
function recordBriefTransition(params: {
	lotFolder: string
	by: string
	reason: string
	oldText: string
	newText: string
	now: Date
}): void {
	const identity = readIdentity({ lotFolder: params.lotFolder })
	appendTransition({
		lotFolder: params.lotFolder,
		next: function briefTransition({ last }) {
			return {
				at: params.now.toISOString(),
				lot: identity?.name ?? '',
				state: last?.state ?? 'working',
				position: last?.position ?? { step: 0, of: 0, station: null, round: null },
				cause: { kind: 'brief', by: params.by, reason: params.reason },
				question: null,
				simulated: identity?.simulated ?? false,
				brief: { from: sha256(params.oldText), to: sha256(params.newText) },
			}
		},
	})
}

function sha256(text: string): string {
	return createHash('sha256').update(text).digest('hex')
}
