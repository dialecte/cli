/**
 * R10: `lot verify --by` through the person-orchestrator-or-independent row of the signer policy (SGN-1 step 3): a lot
 * session, another station and an agent label are refused with no verify line; a placeholder is refused; a person, the
 * orchestrator and exactly `independent-reviewer` pass, and the card's independent review line names the signer.
 */
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { landingLotOf } from '../../test/landing-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { computeStateHash } from '../lib/gate-records/state-hash.ts'
import { independentVerifyPart } from '../lib/review-rounds/independent-verify.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const SNAPSHOT_AT = new Date('2026-11-21T12:00:00.000Z')
const VERIFY_AT = new Date('2026-11-21T12:01:00.000Z')

type Expected = { main: string; name: string; state: string; file: string }

/** A note and the one shell word the refusal's line writes it as. */
type Note = { value: string; quoted: string }

const SPACED: Note = { value: 'late fixes checked', quoted: "'late fixes checked'" }
const APOSTROPHE: Note = {
	value: "person's late fixes checked",
	quoted: "'person'\\''s late fixes checked'",
}

type Row = {
	by: string
	note: Note
	outcome: string
	exitCode: number
	output: (expected: Expected) => string
	signers: string[]
	card: { status: string; detail: string } | undefined
}

/** The refusal of a lot session, another station or an agent label, with the line a person runs. */
function sessionOf(params: { by: string; note?: Note }) {
	const { by, note = SPACED } = params
	return function refusal({ main, name }: Expected): string {
		return `lot verify: refused: --by ${by} is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout: cd ${main} && npx --no-install dialecte lot verify ${name} --by <person> --note ${note.quoted}`
	}
}

function placeholderOutput(): string {
	return 'lot verify: refused: --by <your name> is a placeholder, not a name: sign with your own name'
}

/** The row of a signer the verify refuses. */
function refusedRowOf(params: { by: string; output: Row['output']; note?: Note }): Row {
	return {
		note: SPACED,
		...params,
		outcome: 'refused, no verify line',
		exitCode: 2,
		signers: [],
		card: undefined,
	}
}

/** The row of a signer whose verify is recorded and named by the card. */
function verifiedRowOf(by: string): Row {
	return {
		by,
		note: SPACED,
		outcome: 'recorded and named by the card',
		exitCode: 0,
		output: ({ state, file }) => `lot verify: ${state.slice(0, 12)} by ${by} - ${file}`,
		signers: [by],
		card: { status: 'passed', detail: `independent review: verified by ${by}` },
	}
}

const ROWS: Row[] = [
	refusedRowOf({ by: 'lot-session', output: sessionOf({ by: 'lot-session' }) }),
	refusedRowOf({ by: 'test-writer', output: sessionOf({ by: 'test-writer' }) }),
	refusedRowOf({
		by: 'claude',
		note: APOSTROPHE,
		output: sessionOf({ by: 'claude', note: APOSTROPHE }),
	}),
	refusedRowOf({ by: 'independent-verifier', output: sessionOf({ by: 'independent-verifier' }) }),
	refusedRowOf({ by: '<your name>', output: placeholderOutput }),
	verifiedRowOf('michelguerin'),
	verifiedRowOf('orchestrator'),
	verifiedRowOf('independent-reviewer'),
]

/** Who `verify.jsonl` names; none without the file. */
function signersIn(file: string): string[] {
	if (!existsSync(file)) return []
	return readFileSync(file, 'utf8')
		.split('\n')
		.filter(Boolean)
		.map((line) => (JSON.parse(line) as { by: string }).by)
}

describe(
	'lot verify --by is a person, the orchestrator or the independent reviewer',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ROWS)('--by $by -> $outcome', ({ by, note, exitCode, output, signers, card }) => {
			const lot = landingLotOf()
			const snapshot = runLot({
				cwd: lot.worktree,
				argv: ['snapshot', lot.name, '--round', '1'],
				now: SNAPSHOT_AT,
			})
			if (snapshot.exitCode !== 0) throw new Error(snapshot.output)
			const main = realpathSync(lot.workspace.repository)
			const file = join(lot.lotFolder, 'verify.jsonl')
			const state = computeStateHash(lot.worktree)

			const result = runLot({
				cwd: main,
				argv: ['verify', lot.name, '--by', by, '--note', note.value],
				now: VERIFY_AT,
			})

			expect({
				exitCode: result.exitCode,
				output: result.output,
				signers: signersIn(file),
				card: independentVerifyPart({ folder: lot.lotFolder, lastRound: 1 }),
			}).toEqual({
				exitCode,
				output: output({ main, name: lot.name, state, file }),
				signers,
				card,
			})
		})
	},
)
