/** The records of a reopened lot, as the reopen tests write them: times, the reason, the change request, the approver. */
import type { QueueSupport } from '../src/lib/host/host.types.ts'

/** The times of the pure state rows, one hour apart, the first being the lot's start. */
export const START_TIME = '2026-11-08T10:00:00.000Z'
export const REOPEN_TIME = '2026-11-08T11:00:00.000Z'
export const SECOND_TIME = '2026-11-08T12:00:00.000Z'
export const THIRD_TIME = '2026-11-08T13:00:00.000Z'

/** The time a Given's transition, approval or round is written at, when the row says none. */
export const GIVEN_TIME = '2026-12-01T09:00:00.000Z'

/** The clock the verbs under test run at. */
export const VERB_NOW = new Date('2026-12-02T10:00:00.000Z')

/** What a reopen of the cases says. */
export const REOPEN_REASON = 'the CI is red on shard 2'
export const SECOND_REOPEN_REASON = 'the review found a missed case'

/** The change request every landed lot of these tests holds (`LANDED_CHANGE_REQUEST`, the number the fake host opens). */
export const LANDED_NUMBER = 7
export const LANDED_URL = 'https://host.test/pull/7'

/** The head a pure state row's reopen names, and the time it landed. */
export const LANDED_HEAD = 'a'.repeat(40)
export const LANDED_AT = '2026-11-07T09:00:00.000Z'

/** The one person who approves in these tests. */
export const APPROVER = 'reviewer'

/** The queue the fake host offers a change request into. */
export const MERGE_QUEUE: QueueSupport = { kind: 'queue', noun: 'merge queue' }

/** The run of the reviewer pair `writeRound` appends. */
export const REVIEWER_RUN_PREFIX = 'run-reviewer-round-'

/** The first file a commit of the cases changes: `src/x.ts` is the one the lot's commit made. */
export const CHANGED_FILE = 'src/x.ts'
export const CHANGED_TEXT = 'export const x = 2\n'

/** A file a lot's second and third commits write (it differs from the one before so every commit holds a change). */
export const SECOND_FILE = 'src/y.ts'
export const OTHER_FILE = 'src/z.ts'

/** The span between a round's reviewer start and end. */
export const REVIEWER_SPAN_MS = 1000

/** The base branch the landed lots of these tests merge into. */
export const LOT_BASE = 'main'

/** The files of a lot started by `lot start` (its scope is `src/dataflow/`): its first commit's, a second commit's, one left untracked. */
export const STARTED_OWN_FILE = 'src/dataflow/own.ts'
export const STARTED_SECOND_FILE = 'src/dataflow/second.ts'
export const STARTED_LEFT_FILE = 'src/dataflow/left.ts'
