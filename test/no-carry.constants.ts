import { CHANGE_UNKNOWN } from '../src/lib/tdd/accept-chain.constants.ts'

import type { ReadAcceptancesParams } from '../src/lib/tdd/accept-chain.types.ts'

/** A call's test call lookup that knows no call. */
function noBody(): undefined {
	return undefined
}

/**
 * The carry inputs of a `readAcceptances` call that moves no case: no moves, no call known, and no listing of the
 * change (`CHANGE_UNKNOWN`, the fail-closed neutral value: nothing travels).
 */
export const NO_CARRY: Pick<ReadAcceptancesParams, 'moves' | 'bodyOf' | 'inChange'> = {
	moves: [],
	bodyOf: noBody,
	inChange: CHANGE_UNKNOWN,
}
