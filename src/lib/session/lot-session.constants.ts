import { NEXT_COMMANDS } from '../store/store.constants.ts'

import type { LotStateName } from '../store/store.types.ts'
import type { SessionBudget } from './lot-session.types.ts'

/** The session budget: the one place it is set (no config key, no flag; tuned by changing this constant). */
export const SESSION_BUDGET: SessionBudget = { steps: 2, rounds: 2 }

/** The states whose status and prime show the session line (CB1 section 4.1): a closed or failed lot shows none. */
export const SESSION_LINE_STATES: readonly LotStateName[] = ['working', 'input-required', 'ready']

/** The words of the session line; `{name}` is the lot's folder name. */
export const SESSION_TEXTS = {
	head: 'session:',
	headNoneStarted: `session (none started: ${NEXT_COMMANDS.sessionStart}):`,
	headNoneStartedRunning: 'session (none started):',
	counts: '{steps}, {rounds}',
	budget: '(renew at {steps} / {rounds})',
	due: 'renew due ({due})',
	renewCommand: NEXT_COMMANDS.renew,
	renewAfter: 'renew after {station} ends (run {run})',
	renewRecorded: `session: renew recorded {at} ({reason}): a fresh session from ${NEXT_COMMANDS.prime}`,
	separator: ' · ',
	tokens: 'tokens',
	tokensUnknown: 'n/a',
	atLeast: '≥ ',
	step: ['step', 'steps'],
	round: ['review round', 'review rounds'],
} as const
