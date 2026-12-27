/**
 * R24: `lot decide <id> fixed <n> --by` through the person-or-orchestrator row of the signer policy (SGN-1 step 7,
 * D3b): a person and the orchestrator close the row and `decisions.md` names them; a lot session, a station (the
 * independent reviewer included), an agent label, a placeholder and a missing `--by` are refused, nothing written.
 * The row is in `decisions.md` before the ledger is swapped, it never holds the private note, and a `fixed` refused
 * for its round leaves none.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { landingLotOf } from '../../test/landing-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readDecisions } from '../lib/review-rounds/decisions-table.ts'
import { roundNames } from '../lib/review-rounds/round-names.ts'
import { runRecordVerb } from './record.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const LEDGER = [
	'# Findings ledger - lot',
	'',
	'| id | round | severity | file:line | finding | state |',
	'|---|---|---|---|---|---|',
	'| R1-1 | 1 | nit | src/a.ts:1 | first | open |',
	'',
].join('\n')

type Expected = { main: string; name: string }

type Signed = { decision: string; by: string; when: unknown }

type Row = {
	title: string
	/** The words after `fixed`: the round, its note, the signer. */
	words: string[]
	exitCode: number
	output: (expected: Expected) => unknown
	ledger: string
	signed: Signed[]
	/** The rows `decisions.md` holds once the new ledger waits to be swapped in; undefined when none is written. */
	signedAtSwap: Signed[] | undefined
}

const PRIVATE_NOTE = 'the private words of the fix'

/** The row of a signer whose decision is recorded and named in `decisions.md`. */
function closedRowOf(params: { by: string; note?: string }): Row {
	const { by, note } = params
	const written = note === undefined ? 'fixed 2' : `fixed 2 (${note})`
	const signed = [{ decision: 'fixed R1-1 round 2', by, when: expect.any(String) }]
	return {
		title: `--by ${by}${note === undefined ? '' : ' with a note'} -> closed, decisions.md names it first`,
		words: ['2', ...(note === undefined ? [] : [note]), '--by', by],
		exitCode: 0,
		output: () => expect.stringContaining(`lot decide: R1-1 ${written} - `),
		ledger: LEDGER.replace('| first | open |', `| first | ${written} |`),
		signed,
		signedAtSwap: signed,
	}
}

/** The row of a refused `lot decide fixed`. */
function refusedRowOf(params: { title: string; words: string[]; output: Row['output'] }): Row {
	return { ...params, exitCode: 2, ledger: LEDGER, signed: [], signedAtSwap: undefined }
}

/** The row of a lot session, a station or an agent label, told the line a person runs from the main checkout. */
function sessionRowOf(by: string): Row {
	return refusedRowOf({
		title: `--by ${by} -> refused, nothing written`,
		words: ['2', '--by', by],
		output: ({ main, name }) =>
			expect.stringMatching(
				new RegExp(
					`^lot decide: refused: --by ${by} is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout: cd ${main} && npx --no-install dialecte lot decide \\S*${name} R1-1 fixed 2 --by <person>$`,
				),
			),
	})
}

const ROWS: Row[] = [
	closedRowOf({ by: 'michelguerin' }),
	closedRowOf({ by: 'orchestrator' }),
	closedRowOf({ by: 'michelguerin', note: PRIVATE_NOTE }),
	sessionRowOf('lot-session'),
	sessionRowOf('test-writer'),
	sessionRowOf('independent-reviewer'),
	sessionRowOf('claude'),
	refusedRowOf({
		title: '--by <your name> -> refused as a placeholder, nothing written',
		words: ['2', '--by', '<your name>'],
		output: () =>
			'lot decide: refused: --by <your name> is a placeholder, not a name: sign with your own name',
	}),
	refusedRowOf({
		title: 'no --by -> refused, nothing written',
		words: ['2'],
		output: () => expect.stringContaining('fixed <round> [note] --by <who>'),
	}),
	refusedRowOf({
		title: 'a signed fixed in the round that raised the row -> refused, no decisions.md row',
		words: ['1', '--by', 'michelguerin'],
		output: () =>
			'lot decide: R1-1 was raised in round 1: the round that verified its fix comes after it',
	}),
	refusedRowOf({
		title: 'a signed fixed naming no such round -> refused, no decisions.md row',
		words: ['5', '--by', 'michelguerin'],
		output: () => expect.stringMatching(/^lot decide: fixed 5: round 5 has no snapshot in /),
	}),
]

describe(
	'lot decide fixed is signed by a person or the orchestrator',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ROWS)('$title', ({ words, exitCode, output, ledger, signed, signedAtSwap }) => {
			const lot = landingLotOf()
			const main = realpathSync(lot.workspace.repository)
			const file = join(lot.lotFolder, 'findings-ledger.md')
			writeFileSync(file, LEDGER)
			// the snapshot folder of round 2: a fix may name that round
			mkdirSync(join(lot.lotFolder, roundNames(2).folder))
			const decisions = join(lot.lotFolder, 'decisions.md')
			const before = existsSync(decisions) ? readDecisions(decisions).length : 0
			let atSwap: ReturnType<typeof readDecisions> | undefined

			const result = runRecordVerb({
				verb: 'decide',
				cwd: main,
				argv: [lot.lotFolder, 'R1-1', 'fixed', ...words],
				afterTemporaryWritten: () => {
					atSwap = readDecisions(decisions).slice(before)
				},
			})

			expect({
				exitCode: result.exitCode,
				output: result.output,
				ledger: readFileSync(file, 'utf8'),
				signed: readDecisions(decisions).slice(before),
				signedAtSwap: atSwap,
			}).toEqual({
				exitCode,
				output: output({ main, name: lot.name }),
				ledger,
				signed,
				signedAtSwap,
			})
		})
	},
)
