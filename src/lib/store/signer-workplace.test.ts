/**
 * The dispatch refusal of `--by orchestrator` from a lot's workplace (SGN-1 D1): a form a person or the orchestrator signs, or a person alone,
 * is told the main checkout route alone, never `--by lot-session`; an `any` form keeps the lot-session route; `lot brief` is told both.
 */
import { realpathSync } from 'node:fs'

import { addRoundOf, landingLotOf } from '../../../test/landing-lot.ts'
import { addVerifyThrowaway } from '../../../test/scope-guard-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { workplaceSignerRefusal } from './signer-rules.ts'

import { describe, expect, it } from 'vitest'

import type { LandingLot } from '../../../test/landing-lot.types.ts'

/** A line of a verb a person or the orchestrator signs, with the verb and the line the refusal names. */
type Row = {
	title: string
	/** Where the line runs: the lot's worktree, or a review throwaway beside it. */
	place: 'worktree' | 'round' | 'verify'
	command: string
	argv: (name: string) => string[]
	/** The route the refusal names: the main checkout (a form a person or the orchestrator signs), a lot's own session, or both. */
	route: 'main' | 'lot-session' | 'both'
	verb?: string
	runnable?: string
}

const ROWS: Row[] = [
	{
		place: 'worktree',
		route: 'main',
		title: 'lot approve',
		command: 'lot',
		argv: (name) => ['approve', name, '--by', 'orchestrator'],
		verb: 'lot approve',
		runnable: 'lot approve {lot} --by <person>',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'lot design --approve',
		command: 'lot',
		argv: (name) => ['design', name, '--approve', '--by', 'orchestrator'],
		verb: 'lot design',
		runnable: 'lot design {lot} --approve --by <person>',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'lot design --waive',
		command: 'lot',
		argv: (name) => ['design', name, '--waive', '--by', 'orchestrator', '--reason', 'r'],
		verb: 'lot design',
		runnable: 'lot design {lot} --waive --by <person> --reason r',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'lot risk',
		command: 'lot',
		argv: (name) => ['risk', name, '--effort', 'low', '--by', 'orchestrator', '--reason', 'r'],
		verb: 'lot risk',
		runnable: 'lot risk {lot} --effort low --by <person> --reason r',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'lot start --overlap-ok',
		command: 'lot',
		argv: () => ['start', 'brief.json', '--overlap-ok', '--by', 'orchestrator', '--reason', 'r'],
		verb: 'lot start',
		runnable: 'lot start {cwd}/brief.json --overlap-ok --by <person> --reason r',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'lot start --effort low (a person-or-orchestrator form)',
		command: 'lot',
		argv: () => ['start', 'brief.json', '--effort', 'low', '--by', 'orchestrator', '--reason', 'r'],
		verb: 'lot start',
		runnable: 'lot start {cwd}/brief.json --effort low --by <person> --reason r',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'lot scope --add beside a --drop (the add decides)',
		command: 'lot',
		argv: (name) => [
			'scope',
			name,
			'--drop',
			'src/x.ts',
			'--add',
			'src/y.ts',
			'--by',
			'orchestrator',
			'--reason',
			'r',
		],
		verb: 'lot scope',
		runnable: 'lot scope {lot} --drop src/x.ts --add src/y.ts --by <person> --reason r',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'plan mark',
		command: 'plan',
		argv: () => ['mark', 'plan.md', 'a1', 'done', '--by', 'orchestrator'],
		verb: 'plan mark',
		runnable: 'plan mark {cwd}/plan.md a1 done --by <person>',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'lot unkeep, --by=orchestrator',
		command: 'lot',
		argv: (name) => ['unkeep', name, '--by=orchestrator', '--reason', 'r'],
		verb: 'lot unkeep',
		runnable: 'lot unkeep {lot} --by=<person> --reason r',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'lot scope --add --by orchestrator from the worktree',
		command: 'lot',
		argv: (name) => ['scope', name, '--add', 'src/y.ts', '--by', 'orchestrator', '--reason', 'r'],
		verb: 'lot scope',
		runnable: 'lot scope {lot} --add src/y.ts --by <person> --reason r',
	},
	{
		place: 'round',
		route: 'main',
		title: 'lot scope --add --by orchestrator from its -round-1 throwaway',
		command: 'lot',
		argv: (name) => ['scope', name, '--add', 'src/y.ts', '--by', 'orchestrator', '--reason', 'r'],
		verb: 'lot scope',
		runnable: 'lot scope {lot} --add src/y.ts --by <person> --reason r',
	},
	{
		place: 'verify',
		route: 'main',
		title: 'lot scope --add --by orchestrator from its -verify throwaway',
		command: 'lot',
		argv: (name) => ['scope', name, '--add', 'src/y.ts', '--by', 'orchestrator', '--reason', 'r'],
		verb: 'lot scope',
		runnable: 'lot scope {lot} --add src/y.ts --by <person> --reason r',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'lot scope --add --by Orchestrator from the worktree',
		command: 'lot',
		argv: (name) => ['scope', name, '--add', 'src/y.ts', '--by', 'Orchestrator', '--reason', 'r'],
		verb: 'lot scope',
		runnable: 'lot scope {lot} --add src/y.ts --by <person> --reason r',
	},
	{
		place: 'worktree',
		route: 'main',
		title: "lot scope --add --by ' ORCHESTRATOR ' from the worktree",
		command: 'lot',
		argv: (name) => ['scope', name, '--add', 'src/y.ts', '--by', ' ORCHESTRATOR ', '--reason', 'r'],
		verb: 'lot scope',
		runnable: 'lot scope {lot} --add src/y.ts --by <person> --reason r',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'lot scope --add --by=orchestrator from the worktree',
		command: 'lot',
		argv: (name) => ['scope', name, '--add', 'src/y.ts', '--by=orchestrator', '--reason', 'r'],
		verb: 'lot scope',
		runnable: 'lot scope {lot} --add src/y.ts --by=<person> --reason r',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'handover run --not-a-lot, --by orchestrator first and --by x after',
		command: 'handover',
		argv: () => ['run', '--not-a-lot', '--by', 'orchestrator', '--reason', 'r', '--by', 'x'],
		verb: 'handover run',
		runnable: 'handover run --not-a-lot --by <person> --reason r --by x',
	},
	{
		place: 'verify',
		route: 'main',
		title: 'lot verify, no lot argument, from the -verify throwaway',
		command: 'lot',
		argv: () => ['verify', '--by', 'orchestrator', '--note', 'n'],
		verb: 'lot verify',
		runnable: 'lot verify --by <person> --note n',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'ask answer, a --by consumed as a value (fails closed)',
		command: 'ask',
		argv: () => ['answer', 'a1', 't', '--quote', '--by', '--by', 'orchestrator'],
		verb: 'ask answer',
		runnable: 'ask answer a1 t --quote --by --by <person>',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'lot unkeep --by orchestrator from the worktree',
		command: 'lot',
		argv: (name) => ['unkeep', name, '--by', 'orchestrator', '--reason', 'r'],
		verb: 'lot unkeep',
		runnable: 'lot unkeep {lot} --by <person> --reason r',
	},
	{
		place: 'worktree',
		route: 'lot-session',
		title: 'lot start without --overlap-ok (start.keep, an any form)',
		command: 'lot',
		argv: () => ['start', 'brief.json', '--by', 'orchestrator', '--reason', 'r'],
	},
	{
		place: 'worktree',
		route: 'lot-session',
		title: 'lot scope --drop alone (scope.drop, an any form)',
		command: 'lot',
		argv: (name) => ['scope', name, '--drop', 'src/x.ts', '--by', 'orchestrator', '--reason', 'r'],
	},
	{
		place: 'worktree',
		route: 'lot-session',
		title: 'lot keep (an any form)',
		command: 'lot',
		argv: (name) => ['keep', name, '--by', 'orchestrator', '--reason', 'r'],
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'lot accept (a person-only form)',
		command: 'lot',
		argv: (name) => ['accept', 'c', 'r', '--by', 'orchestrator', '--lot', name],
		verb: 'lot accept',
		runnable: 'lot accept c r --by <person> --lot {lot}',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'lot gone (a person-only form)',
		command: 'lot',
		argv: (name) => ['gone', 'c', 'r', '--by', 'orchestrator', '--lot', name],
		verb: 'lot gone',
		runnable: 'lot gone c r --by <person> --lot {lot}',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'lot voided (a person-only form)',
		command: 'lot',
		argv: (name) => ['voided', 'c', 'r', '--by', 'orchestrator', '--lot', name],
		verb: 'lot voided',
		runnable: 'lot voided c r --by <person> --lot {lot}',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'lot snapshot --beyond-cap (a person-only form)',
		command: 'lot',
		argv: (name) => [
			'snapshot',
			name,
			'--round',
			'1',
			'--beyond-cap',
			'--by',
			'orchestrator',
			'--reason',
			'r',
		],
		verb: 'lot snapshot',
		runnable: 'lot snapshot {lot} --round 1 --beyond-cap --by <person> --reason r',
	},
	{
		place: 'worktree',
		route: 'main',
		title: 'lot station skip (a person-only form)',
		command: 'lot',
		argv: (name) => [
			'station',
			name,
			'skip',
			'test-writer',
			'--by',
			'orchestrator',
			'--reason',
			'r',
		],
		verb: 'lot station',
		runnable: 'lot station {lot} skip test-writer --by <person> --reason r',
	},
	{
		place: 'worktree',
		route: 'both',
		title: 'lot brief (a change of text, or a path move)',
		command: 'lot',
		argv: (name) => ['brief', name, '--from', 'b.json', '--by', 'orchestrator', '--reason', 'r'],
	},
]

const OUTCOME_OF_ROUTE = {
	main: 'the main checkout route, the runnable line',
	'lot-session': 'the lot-session route, sign --by lot-session',
	both: 'the lot-session route for a change of text, the main checkout line for a move',
} as const satisfies Record<Row['route'], string>

/** The rows of one route run from one place, each with its route's outcome for the case title. */
function rowsOf(params: { route: Row['route']; place: Row['place'] }) {
	return ROWS.filter((row) => row.route === params.route && row.place === params.place).map(
		(row) => ({
			...row,
			outcome: OUTCOME_OF_ROUTE[params.route],
		}),
	)
}

/** The main-route refusal of a line: its verb and runnable line, for the lot named. */
function mainRefusalOf(params: { lot: LandingLot; verb?: string; runnable?: string }): string {
	const main = realpathSync(params.lot.repository.root)

	return `${params.verb}: refused: --by orchestrator signs this from the main checkout, never from lot ${params.lot.name}'s worktree: cd ${main} && npx --no-install dialecte ${params.runnable}`
}

const TITLE = "$title -> --by orchestrator from the lot's workplace: $outcome"

describe(
	'workplaceSignerRefusal - the person-or-orchestrator forms',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(rowsOf({ route: 'main', place: 'worktree' }))(TITLE, (row) => {
			const lot = landingLotOf()

			expect(
				workplaceSignerRefusal({
					command: row.command,
					argv: row.argv(lot.name),
					cwd: lot.worktree,
				}),
			).toBe(
				mainRefusalOf({
					lot,
					verb: row.verb,
					runnable: row.runnable?.replace('{lot}', lot.name).replace('{cwd}', lot.worktree),
				}),
			)
		})

		it.each(rowsOf({ route: 'main', place: 'round' }))(TITLE, (row) => {
			const lot = landingLotOf()
			const cwd = addRoundOf({ lot, round: 1 })

			expect(workplaceSignerRefusal({ command: row.command, argv: row.argv(lot.name), cwd })).toBe(
				mainRefusalOf({ lot, verb: row.verb, runnable: row.runnable?.replace('{lot}', lot.name) }),
			)
		})

		it.each(rowsOf({ route: 'main', place: 'verify' }))(TITLE, (row) => {
			const lot = landingLotOf()
			const cwd = addVerifyThrowaway(lot)

			expect(workplaceSignerRefusal({ command: row.command, argv: row.argv(lot.name), cwd })).toBe(
				mainRefusalOf({ lot, verb: row.verb, runnable: row.runnable?.replace('{lot}', lot.name) }),
			)
		})

		it.each(rowsOf({ route: 'lot-session', place: 'worktree' }))(TITLE, (row) => {
			const lot = landingLotOf()

			expect(
				workplaceSignerRefusal({
					command: row.command,
					argv: row.argv(lot.name),
					cwd: lot.worktree,
				}),
			).toBe(
				`--by orchestrator is signed from the main checkout: from lot ${lot.name}'s worktree, sign --by lot-session`,
			)
		})

		it.each(rowsOf({ route: 'both', place: 'worktree' }))(TITLE, (row) => {
			const lot = landingLotOf()
			const main = realpathSync(lot.repository.root)

			expect(
				workplaceSignerRefusal({
					command: row.command,
					argv: row.argv(lot.name),
					cwd: lot.worktree,
				}),
			).toBe(
				`--by orchestrator is signed from the main checkout: from lot ${lot.name}'s worktree, sign --by lot-session for a change of text alone; a path move or an appended entry is signed by a person or the orchestrator from the main checkout: cd ${main} && npx --no-install dialecte lot brief ${lot.name} --from ${lot.worktree}/b.json --by <person> --reason r`,
			)
		})
	},
)
