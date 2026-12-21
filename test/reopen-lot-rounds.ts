/**
 * The raw records of a reopened lot's review rounds and approvals (RW-1): a round as `lot snapshot` leaves it, an
 * approval line. Written raw, so a Given works on any base and no cap refuses it.
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { APPROVAL_LINE_SCHEMA } from '../src/commands/lot-approve.constants.ts'
import { computeStateHash } from '../src/lib/gate-records/state-hash.ts'
import { roundNames } from '../src/lib/review-rounds/round-names.ts'
import { STORE_FILES } from '../src/lib/store/store.constants.ts'
import { headOf } from './landing-repository.ts'
import { LOT_NAME } from './lot-describe.constants.ts'
import {
	APPROVER,
	GIVEN_TIME,
	LANDED_NUMBER,
	REVIEWER_RUN_PREFIX,
	REVIEWER_SPAN_MS,
} from './reopen-lot.constants.ts'
import { eventOf } from './report-events.ts'
import { STEP_EVENTS_CLI } from './station-records-workspace.constants.ts'

import type { LotFolder, WriteRoundParams } from './reopen-lot.types.ts'

/**
 * The snapshot of round `round` as `lot snapshot` leaves it, written raw: `round-<r>/` (empty), `.state` holding the
 * worktree's state hash now, `.deleted`, and `.base` the worktree's HEAD now; with a `verdict`, the round's reviewer
 * start and end appended to `events.jsonl`. It never runs `lot snapshot`, so no cap refuses a Given.
 */
export function writeRound(params: WriteRoundParams): void {
	const { lotFolder, worktree } = params.lot
	const at = params.at ?? GIVEN_TIME
	const names = roundNames(params.round)
	mkdirSync(join(lotFolder, names.folder), { recursive: true })
	writeFileSync(join(lotFolder, names.deleted), '')
	writeFileSync(join(lotFolder, names.base), `${headOf(worktree)}\n`)
	const stateHash = computeStateHash(worktree)
	writeFileSync(join(lotFolder, names.state), `${JSON.stringify({ schema: 1, at, stateHash })}\n`)
	if (params.verdict === undefined) return
	const run = `${REVIEWER_RUN_PREFIX}${params.round}`
	const common = {
		lot: params.lot.name ?? LOT_NAME,
		run,
		station: 'reviewer',
		round: params.round,
		worktreeCli: STEP_EVENTS_CLI,
	}
	const events = [
		eventOf({ id: `ev-${run}-start`, at, kind: 'station.start', ...common }),
		eventOf({
			id: `ev-${run}-end`,
			at: new Date(Date.parse(at) + REVIEWER_SPAN_MS).toISOString(),
			kind: 'station.end',
			verdict: params.verdict,
			stateHash,
			...common,
		}),
	]
	appendFileSync(
		join(lotFolder, STORE_FILES.events),
		events.map((event) => `${JSON.stringify(event)}\n`).join(''),
	)
}

/** Appends one `approvals.jsonl` line: `by` approved `head` of change request #7. */
export function writeApproval(params: {
	lot: LotFolder
	head: string
	by?: string
	at?: string
}): void {
	appendFileSync(
		join(params.lot.lotFolder, STORE_FILES.approvals),
		`${JSON.stringify({
			schema: APPROVAL_LINE_SCHEMA,
			at: params.at ?? GIVEN_TIME,
			by: params.by ?? APPROVER,
			number: LANDED_NUMBER,
			head: params.head,
		})}\n`,
	)
}
