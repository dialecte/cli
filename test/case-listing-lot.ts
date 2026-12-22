/**
 * The lots the listing-failure rows start from: a lot whose second changed test file does not parse, and a stranded-style
 * lot whose red case stays in a file that no longer loads (in every project, or in the second one only). Real verbs
 * (`lot start`, `tdd red`), imports no module the listing failure adds.
 */
import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { STORE_FILES } from '../src/lib/store/store.constants.ts'
import { LOT_FILE } from '../src/lib/worktree/worktree.constants.ts'
import { rebuiltLot, tddIn } from './carry-tdd-workspace.ts'
import {
	LOT_B_BROKEN_TEXT,
	LOT_B_FILE,
	UNCLOSED_CALL_TAIL,
	TWO_PROJECTS_CONFIG,
	VITEST_CONFIG_FILE,
} from './case-listing-failure.constants.ts'
import {
	RETIRE_BUGGY,
	RETIRE_FILE,
	RETIRE_FIXED,
	RETIRE_PRODUCTION,
	A4_CALL,
	A4_RED_AT,
	SUM_CALL,
} from './retire-lot.constants.ts'
import { retireTestOf } from './retire-lot.ts'
import { writeFiles } from './scratch-repository.ts'

import type { RebuiltLot } from './carry-tdd-workspace.types.ts'
import type { AcceptState, RedInBrokenFileParams } from './case-listing-lot.types.ts'
import type { StrandedLot } from './retire-lot.types.ts'

/** A lot whose A (the retire file, one new passing-on-fix case) loads and whose B does not parse. */
export function brokenSecondFileLotOf(): Promise<RebuiltLot> {
	return rebuiltLot({
		committed: { [RETIRE_PRODUCTION]: RETIRE_FIXED, [RETIRE_FILE]: retireTestOf([SUM_CALL]) },
		source: { canned: true },
		rebuilt: {
			[RETIRE_FILE]: retireTestOf([SUM_CALL, A4_CALL]),
			[LOT_B_FILE]: LOT_B_BROKEN_TEXT,
		},
		from: false,
	})
}

/** The file F of the red lot, its call kept, a call that never closes after it: the file no longer parses. */
export function brokenRedFileText(): string {
	return `${retireTestOf([SUM_CALL, A4_CALL])}${UNCLOSED_CALL_TAIL}`
}

/**
 * A4 red in F on the buggy production (a test-first red, in two projects when `twoProjects`), F then no longer
 * loading: for the whole file (a syntax error) or, with `twoProjects`, in the second project only. The case stays in F.
 */
export async function redInBrokenFileLotOf(params: RedInBrokenFileParams): Promise<StrandedLot> {
	const lot = await rebuiltLot({
		committed: {
			[RETIRE_PRODUCTION]: RETIRE_BUGGY,
			[RETIRE_FILE]: retireTestOf([SUM_CALL]),
			...(params.twoProjects && { [VITEST_CONFIG_FILE]: TWO_PROJECTS_CONFIG }),
		},
		source: { canned: true },
		rebuilt: {
			[RETIRE_PRODUCTION]: RETIRE_BUGGY,
			[RETIRE_FILE]: retireTestOf([SUM_CALL, A4_CALL]),
		},
		from: false,
	})
	await tddIn({ cwd: lot.worktree, argv: ['red'], now: A4_RED_AT })
	return { lot, name: basename(lot.lotFolder) }
}

/** What a refused accept must leave as it found it: the lot file and the store's accepts, as text. */
export function acceptStateOf(params: { lot: RebuiltLot }): AcceptState {
	const accepts = join(params.lot.lotFolder, STORE_FILES.accepts)
	const lotFile = join(params.lot.worktree, LOT_FILE)
	return {
		lotFile: existsSync(lotFile) ? readFileSync(lotFile, 'utf8') : undefined,
		accepts: existsSync(accepts) ? readFileSync(accepts, 'utf8') : undefined,
	}
}

/** F rewritten so that it does not parse (the red case's call kept). */
export function breakRedFile(params: { stranded: StrandedLot }): void {
	const { lot } = params.stranded
	writeFiles({ root: lot.worktree, files: { [RETIRE_FILE]: brokenRedFileText() } })
}
