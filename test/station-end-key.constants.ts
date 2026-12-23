/** The records the station-end key tests write by hand: the round a reopened lot is reopened at, and the times of its runs. */
import { GIVEN_TIME } from './reopen-lot.constants.ts'

import type { EndKind } from './station-end-key.types.ts'

/** The review round the reopen of these lots opens. */
export const REOPEN_ROUND = 3

/** The run the cases pair a start and an end by, and a second one. */
export const KEYED_RUN = 'run-keyed-1'
export const OTHER_KEYED_RUN = 'run-keyed-2'

/** The time a run's start is written at, a second after the reopen transition (`GIVEN_TIME`). */
export const AFTER_REOPEN_START = new Date(Date.parse(GIVEN_TIME) + 1000).toISOString()

/** The time a run's end is written at, two seconds after the reopen transition. */
export const AFTER_REOPEN_END = new Date(Date.parse(GIVEN_TIME) + 2000).toISOString()

/** A later end, three seconds after the reopen transition. */
export const LATER_END = new Date(Date.parse(GIVEN_TIME) + 3000).toISOString()

/** A time before the reopen transition: a round-1 approval written long ago. */
export const BEFORE_REOPEN = '2026-11-30T09:00:00.000Z'

/** The vendor and model a start gives, public words. */
export const START_VENDOR = 'vendor-a'
export const START_MODEL = 'model-a'

/** The verdict every end of the shape matrix gives (a cost field, so a retry without `--run` can repeat it); each kind holds another. */
export const END_VERDICT = 'approve'

/** The host event id of the `--event` rows. */
export const END_EVENT = 'h-1'

/** The id of the hand-written pre-RND-1 end of a row. */
export const LEGACY_END_ID = 'ev-legacy-end'

/** The station kinds of the shape matrix: one column each (S, R, K). */
export const END_KINDS: readonly EndKind[] = [
	{
		label: 'S',
		station: 'test-reviewer',
		startWords: ['--step', '2'],
		bareStartWords: ['--step', '2'],
		field: 'step',
		value: 2,
		other: 1,
		otherVerdict: 'back',
		key: { step: 2 },
	},
	{
		label: 'R',
		station: 'reviewer',
		startWords: ['--round', '1'],
		bareStartWords: ['--round', '1'],
		field: 'round',
		value: 1,
		other: 2,
		otherVerdict: 'fix-then-repass',
		key: { round: 1 },
	},
	{
		label: 'K',
		station: 'searcher',
		startWords: ['--attempt', '2'],
		bareStartWords: [],
		field: 'attempt',
		value: 2,
		other: 3,
		otherVerdict: 'back',
		key: { attempt: 2 },
	},
]
