/**
 * R2+R20: `lot accept --by` through the one validator (SGN-1 R2, R22) and its route for a whole-word agent label (R20): a person-only form, from the main checkout of the lot's
 * repository. A person passes there; the orchestrator, a lot session, a station and a whole-word agent label are told
 * where a person signs; a person from the worktree is told the place; a placeholder is refused.
 */
import { existsSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { landingLotOf } from '../../test/landing-lot.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { shellWord } from '../lib/shell-quote.ts'
import { PERSON_SIGNER_REFUSALS } from '../lib/store/signer-rules.constants.ts'
import { signerRefusalOf } from '../lib/store/signer-rules.ts'
import { LOT_FILE } from '../lib/worktree/worktree.constants.ts'
import { LOT_ACCEPT_VERB } from './lot.constants.ts'

import { describe, expect, it } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'

type Row = {
	by: string
	from: 'main' | 'worktree'
	outcome: 'passes' | 'signer' | 'place' | 'placeholder'
}

const ROWS: Row[] = [
	{ by: 'michelguerin', from: 'main', outcome: 'passes' },
	{ by: 'm.guerin', from: 'main', outcome: 'passes' },
	{ by: 'Michel Guerin', from: 'main', outcome: 'passes' },
	{ by: 'user', from: 'main', outcome: 'passes' },
	{ by: 'Charlotte', from: 'main', outcome: 'passes' },
	{ by: 'x', from: 'main', outcome: 'passes' },
	{ by: 'orchestrator', from: 'main', outcome: 'signer' },
	{ by: 'lot-session', from: 'main', outcome: 'signer' },
	{ by: 'test-writer', from: 'main', outcome: 'signer' },
	{ by: 'implementer-1c', from: 'main', outcome: 'signer' },
	{ by: 'claude', from: 'main', outcome: 'signer' },
	{ by: 'lot-orch-2', from: 'main', outcome: 'signer' },
	{ by: 'lot-session', from: 'worktree', outcome: 'signer' },
	{ by: 'michelguerin', from: 'worktree', outcome: 'place' },
	{ by: '<your name>', from: 'main', outcome: 'placeholder' },
]

/** The refusal `lot accept --by` expects for each outcome, for the lot's main checkout. */
function acceptRefusalOf(params: { by: string; main: string; outcome: Row['outcome'] }) {
	const { by, main } = params

	return {
		passes: undefined,
		signer: fillMessage({
			template: PERSON_SIGNER_REFUSALS.signer,
			values: { verb: LOT_ACCEPT_VERB, who: by, main },
		}),
		place: fillMessage({
			template: PERSON_SIGNER_REFUSALS.place,
			values: { verb: LOT_ACCEPT_VERB, path: main },
		}),
		placeholder: expect.stringContaining(by),
	}[params.outcome]
}

const TITLE = '--by $by from the $from checkout -> $outcome'

describe('the accept form of the signer policy', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS.filter((row) => row.from === 'main'))(TITLE, ({ by, outcome }) => {
		const lot = landingLotOf()
		const main = realpathSync(lot.repository.root)

		expect(signerRefusalOf({ form: 'accept', by, cwd: main, lotFolder: lot.lotFolder })).toEqual(
			acceptRefusalOf({ by, main, outcome }),
		)
	})

	it.each(ROWS.filter((row) => row.from === 'worktree'))(TITLE, ({ by, outcome }) => {
		const lot = landingLotOf()
		const main = realpathSync(lot.repository.root)

		expect(
			signerRefusalOf({ form: 'accept', by, cwd: lot.worktree, lotFolder: lot.lotFolder }),
		).toEqual(acceptRefusalOf({ by, main, outcome }))
	})
})

const CASE = 'src/add.test.ts::add > one plus two'
const REASON = 'passes on the base too'

type RouteRow = { by: string; from: 'main' | 'worktree'; output: (lot: LandingLot) => unknown }

/** The session route `lot accept` names for `by`, from the lot's worktree. */
function sessionHereOf(by: string) {
	return () =>
		`lot accept --by ${by}: a lot session accepts without --by, here: npx --no-install dialecte lot accept ${shellWord(CASE)} ${shellWord(REASON)}`
}

const ROUTE_ROWS: RouteRow[] = [
	{ by: 'implementer-1c', from: 'worktree', output: sessionHereOf('implementer-1c') },
	{ by: 'claude', from: 'worktree', output: sessionHereOf('claude') },
	{ by: 'lot-orch-2', from: 'worktree', output: sessionHereOf('lot-orch-2') },
	{ by: '<your name>', from: 'main', output: () => expect.stringContaining('<your name>') },
]

const ROUTE_TITLE = '--by $by from the $from checkout -> refused, nothing written'

/** What `lot accept` wrote for the lot, and how it answered. */
function acceptedOf(params: { lot: LandingLot; result: { exitCode: number; output: string } }) {
	const { lot, result } = params

	return {
		exitCode: result.exitCode,
		output: result.output,
		written:
			existsSync(join(lot.lotFolder, 'accepts.jsonl')) || existsSync(join(lot.worktree, LOT_FILE)),
	}
}

describe('lot accept --by through the command', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROUTE_ROWS.filter((row) => row.from === 'worktree'))(
		ROUTE_TITLE,
		async ({ by, output }) => {
			const lot = landingLotOf()
			const result = await lotCommand({
				cwd: lot.worktree,
				argv: ['accept', CASE, REASON, '--by', by, '--lot', lot.name],
			})

			expect(acceptedOf({ lot, result })).toEqual({
				exitCode: 2,
				output: output(lot),
				written: false,
			})
		},
	)

	it.each(ROUTE_ROWS.filter((row) => row.from === 'main'))(ROUTE_TITLE, async ({ by, output }) => {
		const lot = landingLotOf()
		const result = await lotCommand({
			cwd: realpathSync(lot.repository.root),
			argv: ['accept', CASE, REASON, '--by', by, '--lot', lot.name],
		})

		expect(acceptedOf({ lot, result })).toEqual({
			exitCode: 2,
			output: output(lot),
			written: false,
		})
	})
})
