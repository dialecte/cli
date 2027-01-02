/**
 * The walk: one right line of every `lot` verb, given an option no verb takes, is refused and changes nothing. A verb
 * without a row here fails. Every case runs in a throwaway lot with a bare origin.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { commitOwn, startedLotOf } from '../../test/landing-lot.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { snapshotOf } from '../../test/lot-start-workspace.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { COMMAND_MAP } from '../lib/command-map/command-map.constants.ts'
import { commandSurfaceOf } from '../lib/command-map/command-surface.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { waitLot } from './lot-wait.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The word a line writes where the lot's name goes. */
const LOT = '<lot>'
const OPTION = '--no-such-option'
/** What a verb that refused already answers when it stopped at the words: its usage or its option refusal. */
const OWN_REFUSAL = "the verb's usage or option refusal"

type Row = { verb: string; place: 'worktree' | 'main'; words: string[] }

/** The verbs whose refusal is the one line, naming the option. */
const CHECKED: Row[] = [
	{ verb: 'land', place: 'worktree', words: [LOT] },
	{ verb: 'close', place: 'main', words: [LOT] },
	{ verb: 'prune', place: 'main', words: [LOT, '--yes'] },
	{ verb: 'exempt', place: 'worktree', words: ['a reason'] },
	{ verb: 'accept', place: 'worktree', words: ['a.test.ts::x', 'r'] },
	{ verb: 'revised', place: 'worktree', words: ['a.test.ts', 'r'] },
	{ verb: 'gone', place: 'worktree', words: ['a.ts', 'r'] },
	{
		verb: 'voided',
		place: 'main',
		words: ['a.test.ts::x', 'r', '--by', 'person-a', '--lot', LOT],
	},
	{ verb: 'moved', place: 'worktree', words: ['a.ts', 'b.ts', 'r'] },
]

/** The verbs that refuse already, each in its own words. */
const STRICT: Row[] = [
	{ verb: 'start', place: 'worktree', words: ['none.json'] },
	{ verb: 'status', place: 'worktree', words: [LOT] },
	{ verb: 'forecast', place: 'worktree', words: [LOT] },
	{ verb: 'risk', place: 'worktree', words: [LOT] },
	{ verb: 'wait', place: 'worktree', words: [LOT] },
	{ verb: 'answer', place: 'main', words: [LOT, 'q1', 'yes'] },
	{ verb: 'result', place: 'worktree', words: [LOT] },
	{ verb: 'prime', place: 'worktree', words: [LOT] },
	{ verb: 'session', place: 'worktree', words: [LOT, 'start'] },
	{ verb: 'renew', place: 'worktree', words: [LOT, '--force'] },
	{ verb: 'stop', place: 'worktree', words: [LOT, '--reason', 'r'] },
	{
		verb: 'scope',
		place: 'main',
		words: [LOT, '--add', 'src/n.ts', '--by', 'person-a', '--reason', 'r'],
	},
	{ verb: 'settings', place: 'main', words: [LOT, '--repin', '--by', 'person-a', '--reason', 'r'] },
	{ verb: 'keep', place: 'worktree', words: [LOT, '--by', 'person-a', '--reason', 'r'] },
	{ verb: 'unkeep', place: 'main', words: [LOT, '--by', 'person-a', '--reason', 'r'] },
	{ verb: 'station', place: 'worktree', words: [LOT, 'start', 'implement'] },
	{ verb: 'mutation', place: 'worktree', words: ['off'] },
	{
		verb: 'finding',
		place: 'worktree',
		words: [LOT, '--round', '1', '--severity', 'nit', '--at', 'a.ts:1', 'text'],
	},
	{ verb: 'decide', place: 'worktree', words: [LOT, 'F1', 'open'] },
	{ verb: 'snapshot', place: 'worktree', words: [LOT, '--round', '1'] },
	{ verb: 'choice', place: 'main', words: [LOT, '--by', 'person-a', 'd'] },
	{ verb: 'standard', place: 'worktree', words: [LOT, 'outside', 'note'] },
	{ verb: 'delta', place: 'worktree', words: [LOT, '--round', '2'] },
	{ verb: 'recap', place: 'worktree', words: [LOT] },
	{ verb: 'verify', place: 'main', words: [LOT, '--by', 'person-a', '--note', 'n'] },
	{ verb: 'report', place: 'worktree', words: [LOT] },
	{ verb: 'stats', place: 'worktree', words: [] },
	{ verb: 'export', place: 'worktree', words: [LOT, 'out'] },
	{
		verb: 'brief',
		place: 'main',
		words: [LOT, '--from', 'b.json', '--by', 'person-a', '--reason', 'r'],
	},
	{ verb: 'describe', place: 'worktree', words: [LOT] },
	{ verb: 'review', place: 'worktree', words: [LOT] },
	{ verb: 'approve', place: 'main', words: [LOT, '--by', 'person-a'] },
	{ verb: 'design', place: 'worktree', words: [LOT, '--from', 'd.md'] },
]

/** `OWN_REFUSAL` for an output that is one of those forms, else the output as it is, so a later refusal shows. */
function answerOf(params: { verb: string; output: string }): string {
	const { verb, output } = params
	const isOwnRefusal =
		output === renderLotUsage() ||
		output.startsWith(`lot ${verb}: expected `) ||
		(verb === 'mutation' && output.startsWith('lot: mutation takes no reason'))
	return isOwnRefusal ? OWN_REFUSAL : output
}

/** What a refused line leaves as it was: the lot folder, the declaration, the worktree and origin's refs. */
function stateOf(lot: LandingLot) {
	const declaration = join(lot.worktree, '.dialecte', 'lot.json')
	return {
		lotFolder: snapshotOf(lot.lotFolder),
		declaration: existsSync(declaration) ? readFileSync(declaration, 'utf8') : undefined,
		worktree: git({ root: lot.worktree, args: ['status', '--porcelain'] }),
		head: git({ root: lot.worktree, args: ['rev-parse', 'HEAD'] }),
		origin: git({ root: lot.workspace.repository, args: ['ls-remote', lot.repository.origin] }),
	}
}

/** The row's line with the unknown option, run on a lot of its own (`wait` by `waitLot`, as `run` does). */
async function walked(row: Row) {
	const lot = startedLotOf()
	commitOwn({ lot, file: 'src/dataflow/own.ts' })
	const cwd = row.place === 'main' ? lot.workspace.repository : lot.worktree
	const words = [...row.words.map((word) => (word === LOT ? lot.name : word)), OPTION]
	const before = stateOf(lot)
	const result =
		row.verb === 'wait'
			? await waitLot({ cwd, argv: words })
			: await lotCommand({ cwd, argv: [row.verb, ...words] })
	return { result, before, after: stateOf(lot) }
}

describe(
	'lot: every verb refuses an option it does not know',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('A the rows of the walk are the verbs of the lot usage', () => {
			const surface = commandSurfaceOf({ name: 'lot', entry: COMMAND_MAP.lot })

			expect([...CHECKED, ...STRICT].map((row) => row.verb).sort()).toEqual(
				[...surface.verbs].sort(),
			)
		})

		it.each(CHECKED)(
			'A lot $verb --no-such-option → exit 2, the one line naming it, unchanged',
			async (row) => {
				const ran = await walked(row)

				expect({ result: ran.result, after: ran.after }).toEqual({
					result: {
						exitCode: 2,
						output: `lot ${row.verb}: unknown option --no-such-option: nothing run`,
					},
					after: ran.before,
				})
			},
		)

		it.each(STRICT)('A lot $verb --no-such-option → exit 2, unchanged (guard)', async (row) => {
			const ran = await walked(row)

			const answer = answerOf({ verb: row.verb, output: ran.result.output })

			expect({ exitCode: ran.result.exitCode, answer, after: ran.after }).toEqual({
				exitCode: 2,
				answer: OWN_REFUSAL,
				after: ran.before,
			})
		})
	},
)
