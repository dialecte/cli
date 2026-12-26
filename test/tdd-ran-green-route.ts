/** The readers of the route a refusal names for a ran-green case the base cannot run. */
import { realpathSync } from 'node:fs'
import { basename, join } from 'node:path'

import { LOT_LINK_SEGMENTS } from '../src/lib/store/store.constants.ts'
import { lotCommand } from './lot-command.ts'
import { cannotJudgeRouteOf, escaped } from './red-b-lot-lines.ts'
import {
	ANY_LOT_MARK,
	PRINTED_ROUTE_PATTERN,
	PRINTED_ROUTE_REASON,
} from './tdd-ran-green-route.constants.ts'
import { CANNOT_JUDGE_HEAD } from './tdd-red-lot-symbol.constants.ts'
import {
	BASE_RED_REVISED_AT,
	BASE_RED_STATION_START,
} from './tdd-runners-base-red-workspace.constants.ts'

/** The name of the lot whose worktree is `root`: the name of the folder its lot link leads to. */
export function lotNameAt(root: string): string {
	return basename(realpathSync(join(root, ...LOT_LINK_SEGMENTS)))
}

/** The pattern of a whole reason: the base cannot judge the case `id`, its outcome alone, then the exact-entry route of any lot. */
export function cannotJudgeThenRoutePattern(id: string): RegExp {
	const route = escaped(cannotJudgeRouteOf({ id, lot: ANY_LOT_MARK })).replace(ANY_LOT_MARK, '\\S+')
	return new RegExp(`^${escaped(CANNOT_JUDGE_HEAD)}[^;]+; ${route}$`)
}

/** The pattern of a whole reason that ends at its outcome: the base cannot judge the case, with no route after. */
export function cannotJudgeAloneReasonPattern(): RegExp {
	return new RegExp(`^${escaped(CANNOT_JUDGE_HEAD)}[^;]+$`)
}

/**
 * Runs in `root` the two verbs the route printed in `output` names, as written (the step number and the reason filled
 * in): their exit codes, none when the output prints no route.
 */
export async function followPrintedRoute(params: {
	root: string
	output: string
}): Promise<number[]> {
	const [, lot, testCase] = PRINTED_ROUTE_PATTERN.exec(params.output) ?? []
	if (lot === undefined || testCase === undefined) return []
	const station = await lotCommand({
		cwd: params.root,
		argv: ['station', lot, 'start', 'test-writer', '--step', '1'],
		now: BASE_RED_STATION_START,
	})
	const revised = await lotCommand({
		cwd: params.root,
		argv: ['revised', testCase, PRINTED_ROUTE_REASON],
		now: BASE_RED_REVISED_AT,
	})
	return [station.exitCode, revised.exitCode]
}
