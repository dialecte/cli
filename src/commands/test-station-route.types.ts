import type { LotStatusQuestionRecord } from '../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { LotStateName } from '../lib/store/store.types.ts'

/** How a lot takes a test-writer station once no question of it is open. */
export type AnsweredTestStationRoute =
	/** The lot works and its test-writer station runs, started at `start`. */
	| { kind: 'running'; start: string }
	/** The lot works: a start, once the other running `station` (when one does) has ended. */
	| { kind: 'start'; station?: string }
	/** The lot is ready and landed: the same start reopens it, once the edit `station` left open has ended. */
	| { kind: 'reopen'; station?: string }
	/** The lot is ready and never landed: no station reopens it. `carries`: its worktree holds a tdd ledger. */
	| { kind: 'fresh'; carries: boolean }
	/** No station starts on the lot again. */
	| { kind: 'closed'; state: LotStateName | 'merged' }

/** How a lot takes a test-writer station; `answer`: its open `questions` come first, then the `answered` route. */
export type TestStationRoute =
	| AnsweredTestStationRoute
	| {
			kind: 'answer'
			questions: LotStatusQuestionRecord[]
			answered: Exclude<AnsweredTestStationRoute, { kind: 'fresh' | 'closed' }>
	  }
