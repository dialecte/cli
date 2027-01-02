/**
 * `lot start --from` of a lot holding retirements: the file is copied whole and its sha256 recorded, and `tdd red` in
 * the rebuilt lot carries no red a person retired, there or in the rebuilt lot itself.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { A4_LABEL, RETIRE_PERSON } from '../../test/retire-lot.constants.ts'
import { retirementLineOf, retireWordsOf } from '../../test/retire-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import {
	AGAIN_RED_AT,
	AGAIN_SECOND_RED_AT,
	AGAIN_VOID_AT,
	B_FIXED,
	B_GREEN_AT,
	B_KEPT_LABEL,
	B_RED_AT,
	B_RETIRED_LABEL,
	CARRY_RETIREMENTS_COPY,
	OTHER_PACKAGE,
	SOURCE_GREEN_AT,
} from '../../test/voided-lot.constants.ts'
import {
	provenLotOf,
	proveOtherPackage,
	rebuiltFromOf,
	retireAs,
	voidA4,
	writeOtherPackage,
} from '../../test/voided-lot.ts'
import { sha256Of } from '../lib/corpus/corpus-lock.ts'
import { RETIREMENTS_FILE } from '../lib/store/retirements.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StrandedLot } from '../../test/retire-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The text of a file, undefined when there is none. */
function textOf(file: string): string | undefined {
	return existsSync(file) ? readFileSync(file, 'utf8') : undefined
}

/** What the start of a rebuilt lot recorded of the retirements: the copy's text and the record's hash. */
function carriedRetirementsOf(stranded: StrandedLot): { copy?: string; hash?: unknown } {
	const { lotFolder } = stranded.lot
	const record = JSON.parse(readFileSync(join(lotFolder, STORE_FILES.carry), 'utf8')) as {
		retirements?: unknown
	}
	return {
		copy: textOf(join(lotFolder, STORE_FILES.carryCopies, CARRY_RETIREMENTS_COPY)),
		hash: record.retirements,
	}
}

/** The red receipts of the case `label` (A4 by default) in the lot's ledger: each one's time and flags. */
function redsOf(params: {
	stranded: StrandedLot
	label?: string
}): Array<{ at: string; flags: string[] }> {
	const { stranded, label = A4_LABEL } = params
	const ledger = readLedger(stranded.lot.worktree)
	if ('failure' in ledger) throw new Error(ledger.failure)
	return ledger.entries.flatMap((entry) =>
		entry.kind === 'red' && `${entry.file}::${entry.name}` === label
			? [{ at: entry.at, flags: [...(entry.flags ?? [])] }]
			: [],
	)
}

/** `tdd red` in the lot's worktree: the line it prints for A4. */
async function redLineOf(params: { stranded: StrandedLot; now: Date }): Promise<string> {
	const red = await tddIn({ cwd: params.stranded.lot.worktree, argv: ['red'], now: params.now })
	return red.output.split('\n').find((line) => line.includes(A4_LABEL)) ?? ''
}

/** The text of the source lot's retirements file, as it stands. */
function sourceRetirementsOf(stranded: StrandedLot): string {
	return readFileSync(join(stranded.lot.lotFolder, RETIREMENTS_FILE), 'utf8')
}

describe(
	'a lot rebuilt from a lot holding retirements',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('A4 voided in the source -> the file copied whole with its sha256, and tdd red carries no red: its red was retired', async () => {
			const source = await provenLotOf()
			await voidA4({ stranded: source })
			const retirements = sourceRetirementsOf(source)
			const rebuilt = await rebuiltFromOf({ stranded: source })

			const line = await redLineOf({ stranded: rebuilt, now: AGAIN_RED_AT })

			expect({
				carried: carriedRetirementsOf(rebuilt),
				reds: redsOf({ stranded: rebuilt }),
				line,
			}).toEqual({
				carried: { copy: retirements, hash: sha256Of(retirements) },
				reds: [],
				line: expect.stringContaining(
					`not carried from ${source.name}: its red was retired by ${RETIRE_PERSON}`,
				),
			})
		})

		it('a source with no retirements -> no copy, no hash in the record, its red carried', async () => {
			const source = await provenLotOf()
			const rebuilt = await rebuiltFromOf({ stranded: source })

			await redLineOf({ stranded: rebuilt, now: AGAIN_RED_AT })

			expect({
				carried: carriedRetirementsOf(rebuilt),
				reds: redsOf({ stranded: rebuilt }),
			}).toEqual({
				carried: { copy: undefined, hash: undefined },
				reds: [{ at: AGAIN_RED_AT.toISOString(), flags: ['carried'] }],
			})
		})

		it('a retirement of the same label in another package -> copied with the file, and the red still carried', async () => {
			const source = await provenLotOf()
			const line = { ...retirementLineOf({ through: SOURCE_GREEN_AT }), package: OTHER_PACKAGE }
			appendFileSync(join(source.lot.lotFolder, RETIREMENTS_FILE), `${JSON.stringify(line)}\n`)
			const retirements = sourceRetirementsOf(source)
			const rebuilt = await rebuiltFromOf({ stranded: source })

			await redLineOf({ stranded: rebuilt, now: AGAIN_RED_AT })

			expect({
				carried: carriedRetirementsOf(rebuilt),
				reds: redsOf({ stranded: rebuilt }),
			}).toEqual({
				carried: { copy: retirements, hash: sha256Of(retirements) },
				reds: [{ at: AGAIN_RED_AT.toISOString(), flags: ['carried'] }],
			})
		})

		it('a carried red voided in the rebuilt lot -> the next tdd red carries none, the case is judged on the lot base', async () => {
			const source = await provenLotOf()
			const rebuilt = await rebuiltFromOf({ stranded: source })
			await redLineOf({ stranded: rebuilt, now: AGAIN_RED_AT })
			const voided = await retireAs({
				retireVerb: 'voided',
				cwd: rebuilt.lot.start.repository,
				words: retireWordsOf({ stranded: rebuilt }),
				now: AGAIN_VOID_AT,
			})

			const line = await redLineOf({ stranded: rebuilt, now: AGAIN_SECOND_RED_AT })

			expect({
				voided: voided.exitCode,
				reds: redsOf({ stranded: rebuilt }),
				line,
			}).toEqual({
				voided: 0,
				reds: [{ at: AGAIN_RED_AT.toISOString(), flags: ['carried'] }],
				line: expect.stringContaining(
					'it ran green and fails on the lot base: written after the code',
				),
			})
		})

		it("a case of a package below the root retired in the source -> not carried there, the package's other case carried", async () => {
			const source = await provenLotOf()
			await proveOtherPackage({ stranded: source })
			const retired = {
				...retirementLineOf({ label: B_RETIRED_LABEL, redAt: B_RED_AT, through: B_GREEN_AT }),
				package: OTHER_PACKAGE,
			}
			appendFileSync(join(source.lot.lotFolder, RETIREMENTS_FILE), `${JSON.stringify(retired)}\n`)
			const rebuilt = await rebuiltFromOf({ stranded: source })
			const cwd = writeOtherPackage({ stranded: rebuilt, production: B_FIXED })

			const red = await tddIn({ cwd, argv: ['red'], now: AGAIN_RED_AT })

			expect({
				line: red.output.split('\n').find((line) => line.includes(B_RETIRED_LABEL)),
				retiredReds: redsOf({ stranded: rebuilt, label: B_RETIRED_LABEL }),
				keptReds: redsOf({ stranded: rebuilt, label: B_KEPT_LABEL }),
			}).toEqual({
				line: expect.stringContaining(
					`not carried from ${source.name}: its red was retired by ${RETIRE_PERSON}`,
				),
				retiredReds: [],
				keptReds: [{ at: AGAIN_RED_AT.toISOString(), flags: ['carried'] }],
			})
		})
	},
)
