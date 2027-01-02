/**
 * `lot accept` needs engine evidence: without `--by` it runs the evidence reader
 * in the lot's worktree and, with evidence, writes the `lot.json` entry (its reason prefixed) and an `accept` line in the
 * lot store's `accepts.jsonl`; without, it refuses with the reader's line, exit 2, nothing written. `--by` is a person's
 * signature: refused in any worktree, refused from a fresh clone naming the lot folder, refused for an orchestrator, a
 * lot session or a station; from the lot repository's main checkout it writes a `person` line and the entry. `tdd red`
 * appends a `confirmed` line for an accepted case whose test file changed around it.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, unlinkSync } from 'node:fs'
import { basename, join } from 'node:path'

import { rebuiltLot, reviewThrowawayOf, tddIn } from '../../test/carry-tdd-workspace.ts'
import { TDD_NOW } from '../../test/carry-workspace.constants.ts'
import { lotCommand } from '../../test/lot-command.ts'
import {
	cloneRepository,
	git,
	initializeRepository,
	writeFiles,
} from '../../test/scratch-repository.ts'
import {
	HELPER_SCENARIO_TIMEOUT,
	LOT_TDD_SCENARIO_TIMEOUT,
} from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { shellWord } from '../lib/shell-quote.ts'
import { OPEN_NOTE_SELF, OPEN_NOTE_STATES } from '../lib/tdd/file-freeze.constants.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { PASSES_ON_BASE_TOO, PROVES_NOTHING, RED_ON_BASE_FLAG } from '../lib/tdd/tdd.constants.ts'
import { LOT_FILE } from '../lib/worktree/worktree.constants.ts'
import { PERSON_ACCEPT_RED_REFUSALS } from './lot.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'
import type { TddReceipt } from '../lib/tdd/tdd.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The store file `lot accept` appends its evidence to (design A1; its `STORE_FILES` key is the implementer's). */
const ACCEPTS_FILE = 'accepts.jsonl'

/** The sha256 of a file's bytes, as a store line's `fileHash` records it. */
function sha256Of(path: string): string {
	return createHash('sha256').update(readFileSync(path)).digest('hex')
}

const FILE = 'src/dataflow/add.test.ts'
const PRODUCTION = 'src/dataflow/add.ts'
const DONE =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
/** Wrong for a negative left operand. */
const BUGGY =
	'export function add(left: number, right: number): number {\n\treturn Math.abs(left) + right\n}\n'
const SUM_CALL = "\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3) })"
const NEGATIVE_CALL = "\tit('minus one plus two → one', () => { expect(add(-1, 2)).toBe(1) })"
const DOUBLE_CALL = "\tit('two plus two → four', () => { expect(add(2, 2)).toBe(4) })"
const EDITED_DOUBLE_CALL = "\tit('two plus two → four', () => { expect(add(2, 2)).toEqual(4) })"
/** The negative case weakened at review: it passes on the buggy production too. */
const EDITED_NEGATIVE_CALL =
	"\tit('minus one plus two → one', () => { expect(add(-1, 2)).toBeGreaterThan(0) })"
const NEGATIVE = `${FILE}::add > minus one plus two → one`
const DOUBLE = `${FILE}::add > two plus two → four`
const REASON = 'negatives were already summed right'
const PERSON = 'person-a'
const AFTER_CODE_VERDICT = 'it ran green and fails on the lot base: written after the code'
const REVISION_REASON = 'the double case was rewritten at review'
/** Why the edited double case is accepted: the base summed it right already. */
const DOUBLE_REASON = 'two plus two was already four on the lot base'
const BASE_VERDICT = 'it ran green and passes on the lot base: existing behaviour'
/**
 * The base-too refusal of a revised case that already holds a red receipt (a red at any caseHash leaves the accept no
 * evidence): it offers no `lot accept`, only a new red from an edit of the test, or a person's `lot voided`.
 */
const BASE_TOO_AFTER_RED =
	'passes on the base too: the revision proves nothing, and its red receipt rules out an accept; prove it red: in a test-writer station edit the test so it fails on the unchanged production (lot revised), then tdd red; when the case is a guard by nature, a person voids its red: lot voided <case> <reason>'
/**
 * After the lot's start (`CARRY_NOW`) and before `TDD_NOW`, the time the last `tdd red` and `lot accept` run at: a first
 * red, then the test station starts, then the edited case is revised.
 */
const FIRST_RED_AT = new Date('2026-11-24T09:30:00.000Z')
const TEST_WRITER_START = new Date('2026-11-24T09:40:00.000Z')
const REVISED_AT = new Date('2026-11-24T09:50:00.000Z')

/** A test file of `describe('add')` holding the calls. */
function testOf(calls: string[]): string {
	return [
		"import { add } from './add.ts'",
		"import { afterEach, describe, expect, it, vi } from 'vitest'",
		"describe('add', () => {",
		...calls,
		'})',
		'',
	].join('\n')
}

const BASE_TEST = testOf([SUM_CALL])

/** A real lot (started without `--from`) whose base holds `base` and the sum case, its worktree `worktree`. */
async function lotOf(params: {
	base: string
	worktree: Record<string, string>
}): Promise<RebuiltLot> {
	return rebuiltLot({
		committed: { [PRODUCTION]: params.base, [FILE]: BASE_TEST },
		source: { canned: true },
		rebuilt: params.worktree,
		from: false,
	})
}

/** A lot whose new negative case passes on the fix and fails on the base: written after the code. */
function afterCodeLot(): Promise<RebuiltLot> {
	return lotOf({
		base: BUGGY,
		worktree: { [PRODUCTION]: DONE, [FILE]: testOf([SUM_CALL, NEGATIVE_CALL]) },
	})
}

/** A lot whose new double case passes on the base already: existing behaviour. */
function existingBehaviourLot(): Promise<RebuiltLot> {
	return lotOf({ base: DONE, worktree: { [FILE]: testOf([SUM_CALL, DOUBLE_CALL]) } })
}

/** `lot accept <words>` from `cwd`, through the lot command's async entry. */
function accept(params: { cwd: string; words: string[] }) {
	return lotCommand({ cwd: params.cwd, argv: ['accept', ...params.words], now: TDD_NOW })
}

/** The newest receipt of `kind` of the case `label` in a worktree's ledger. */
function lastReceiptOf(params: {
	worktree: string
	label: string
	kind: TddReceipt['kind']
}): TddReceipt | undefined {
	const ledger = readLedger(params.worktree)
	if ('failure' in ledger) return undefined
	return ledger.entries
		.filter(
			(entry): entry is TddReceipt =>
				entry.kind === params.kind && `${entry.file}::${entry.name}` === params.label,
		)
		.at(-1)
}

/** The lines of the lot store's `accepts.jsonl`, parsed; none when absent. */
function acceptLinesOf(lotFolder: string): Array<Record<string, unknown>> {
	const path = join(lotFolder, ACCEPTS_FILE)
	if (!existsSync(path)) return []
	return readFileSync(path, 'utf8')
		.split('\n')
		.filter((line) => line.trim() !== '')
		.map((line) => JSON.parse(line) as Record<string, unknown>)
}

/** The `accept` list of the worktree's `lot.json`; undefined when there is none. */
function acceptsOf(worktree: string): unknown {
	const path = join(worktree, LOT_FILE)
	return existsSync(path)
		? (JSON.parse(readFileSync(path, 'utf8')) as { accept?: unknown }).accept
		: undefined
}

/** What a refused accept must leave: exit 2, its line shown, no entry, no store line. */
const REFUSED = { exitCode: 2, line: true, accepts: undefined, store: [] }

describe(
	'lot accept without --by: the evidence reader decides',
	{ timeout: HELPER_SCENARIO_TIMEOUT },
	() => {
		it('a case that passes on the lot base (tdd red said so) → exit 0, the entry prefixed existing behaviour, a base store line at its hashes', async () => {
			const lot = await existingBehaviourLot()
			await tddIn({ cwd: lot.worktree, argv: ['red'] })
			const refusal = lastReceiptOf({ worktree: lot.worktree, label: DOUBLE, kind: 'refused' })

			const result = await accept({ cwd: lot.worktree, words: [DOUBLE, REASON] })

			expect({
				exitCode: result.exitCode,
				accepts: acceptsOf(lot.worktree),
				store: acceptLinesOf(lot.lotFolder),
			}).toEqual({
				exitCode: 0,
				accepts: [
					{ case: DOUBLE, reason: `existing behaviour (passes on the lot base): ${REASON}` },
				],
				store: [
					expect.objectContaining({
						kind: 'accept',
						case: DOUBLE,
						caseHash: refusal?.caseHash,
						fileHash: sha256Of(join(lot.worktree, FILE)),
						evidence: 'base',
						reason: expect.stringContaining(REASON),
					}),
				],
			})
		})

		it('a case that passes on the lot base, then a tdd green refused at the same case hash → exit 0, a base store line', async () => {
			const lot = await existingBehaviourLot()
			await tddIn({ cwd: lot.worktree, argv: ['red'] })
			const baseRefusal = lastReceiptOf({ worktree: lot.worktree, label: DOUBLE, kind: 'refused' })
			await tddIn({ cwd: lot.worktree, argv: ['green'] })
			const greenRefusal = lastReceiptOf({ worktree: lot.worktree, label: DOUBLE, kind: 'refused' })

			const result = await accept({ cwd: lot.worktree, words: [DOUBLE, REASON] })

			expect({
				greenRefusalIsOther: greenRefusal?.reason !== BASE_VERDICT,
				sameCaseHash: greenRefusal?.caseHash === baseRefusal?.caseHash,
				exitCode: result.exitCode,
				store: acceptLinesOf(lot.lotFolder).map((line) => line.evidence),
			}).toEqual({
				greenRefusalIsOther: true,
				sameCaseHash: true,
				exitCode: 0,
				store: ['base'],
			})
		})

		it('a revised case that passes on the base too (tdd red said so in a test station) → exit 0, the entry prefixed existing behaviour, a base store line at its hashes', async () => {
			// the lot's new double case refused on the base verdict, then edited at review and revised in the test station
			const lot = await existingBehaviourLot()
			await tddIn({ cwd: lot.worktree, argv: ['red'], now: FIRST_RED_AT })
			const first = lastReceiptOf({ worktree: lot.worktree, label: DOUBLE, kind: 'refused' })
			writeFiles({ root: lot.worktree, files: { [FILE]: testOf([SUM_CALL, EDITED_DOUBLE_CALL]) } })
			const started = runLot({
				cwd: lot.worktree,
				argv: ['station', basename(lot.lotFolder), 'start', 'test-writer'],
				now: TEST_WRITER_START,
			})
			const revised = await lotCommand({
				cwd: lot.worktree,
				argv: ['revised', DOUBLE, REVISION_REASON],
				now: REVISED_AT,
			})
			await tddIn({ cwd: lot.worktree, argv: ['red'] })
			const refusal = lastReceiptOf({ worktree: lot.worktree, label: DOUBLE, kind: 'refused' })

			const result = await accept({ cwd: lot.worktree, words: [DOUBLE, DOUBLE_REASON] })

			expect({
				setup: [first?.reason, started.exitCode, revised.exitCode],
				refusedFor: refusal?.reason,
				exitCode: result.exitCode,
				accepts: acceptsOf(lot.worktree),
				store: acceptLinesOf(lot.lotFolder),
			}).toEqual({
				setup: [BASE_VERDICT, 0, 0],
				refusedFor: PASSES_ON_BASE_TOO,
				exitCode: 0,
				accepts: [
					{
						case: DOUBLE,
						reason: `existing behaviour (passes on the lot base): ${DOUBLE_REASON}`,
					},
				],
				store: [
					expect.objectContaining({
						kind: 'accept',
						case: DOUBLE,
						caseHash: refusal?.caseHash,
						fileHash: sha256Of(join(lot.worktree, FILE)),
						evidence: 'base',
						reason: expect.stringContaining(DOUBLE_REASON),
					}),
				],
			})
		})

		it('a revised case red at an earlier version, edited before its green, that passes on the base too → tdd red refuses it naming a new red, never lot accept (which refuses there)', async () => {
			// the lot's new negative case red on the buggy production, weakened at review before its green, revised
			const lot = await lotOf({
				base: BUGGY,
				worktree: { [PRODUCTION]: BUGGY, [FILE]: testOf([SUM_CALL, NEGATIVE_CALL]) },
			})
			await tddIn({ cwd: lot.worktree, argv: ['red'], now: FIRST_RED_AT })
			const red = lastReceiptOf({ worktree: lot.worktree, label: NEGATIVE, kind: 'red' })
			writeFiles({
				root: lot.worktree,
				files: { [FILE]: testOf([SUM_CALL, EDITED_NEGATIVE_CALL]) },
			})
			const started = runLot({
				cwd: lot.worktree,
				argv: ['station', basename(lot.lotFolder), 'start', 'test-writer'],
				now: TEST_WRITER_START,
			})
			const revised = await lotCommand({
				cwd: lot.worktree,
				argv: ['revised', NEGATIVE, REVISION_REASON],
				now: REVISED_AT,
			})

			const result = await tddIn({ cwd: lot.worktree, argv: ['red'] })
			const refusal = lastReceiptOf({ worktree: lot.worktree, label: NEGATIVE, kind: 'refused' })
			const accepted = await accept({ cwd: lot.worktree, words: [NEGATIVE, REASON] })

			expect({
				setup: [red?.at, started.exitCode, revised.exitCode],
				refusedFor: refusal?.reason,
				marked: refusal?.onLotBase,
				offersAccept: result.output
					.split('\n')
					.some((line) => line.includes(NEGATIVE) && line.includes('lot accept')),
				acceptExitCode: accepted.exitCode,
			}).toEqual({
				setup: [FIRST_RED_AT.toISOString(), 0, 0],
				refusedFor: BASE_TOO_AFTER_RED,
				marked: true,
				offersAccept: false,
				acceptExitCode: 2,
			})
		})

		it('a case written after the code (tdd red said so) → exit 2 with the refusal and its time, nothing written', async () => {
			const lot = await afterCodeLot()
			await tddIn({ cwd: lot.worktree, argv: ['red'] })
			const refusal = lastReceiptOf({ worktree: lot.worktree, label: NEGATIVE, kind: 'refused' })

			const result = await accept({ cwd: lot.worktree, words: [NEGATIVE, REASON] })

			expect({
				exitCode: result.exitCode,
				line: result.output
					.split('\n')
					.some(
						(line) =>
							line.includes(`${NEGATIVE}: `) &&
							line.includes(AFTER_CODE_VERDICT) &&
							line.includes(refusal?.at ?? 'no refusal') &&
							line.endsWith('; an accept records what tdd saw'),
					),
				marked: refusal?.onLotBase,
				accepts: acceptsOf(lot.worktree),
				store: acceptLinesOf(lot.lotFolder),
			}).toEqual({ ...REFUSED, marked: true })
		})

		it('a case with a red receipt (red then green) → exit 2: it can be proven, the test station named, nothing written', async () => {
			const lot = await lotOf({
				base: BUGGY,
				worktree: { [PRODUCTION]: BUGGY, [FILE]: testOf([SUM_CALL, NEGATIVE_CALL]) },
			})
			await tddIn({ cwd: lot.worktree, argv: ['red'] })
			writeFiles({ root: lot.worktree, files: { [PRODUCTION]: DONE } })
			await tddIn({ cwd: lot.worktree, argv: ['green'] })
			const red = lastReceiptOf({ worktree: lot.worktree, label: NEGATIVE, kind: 'red' })
			const name = basename(lot.lotFolder)

			const result = await accept({ cwd: lot.worktree, words: [NEGATIVE, REASON] })

			expect({
				exitCode: result.exitCode,
				line: result.output.includes(
					`${NEGATIVE} has a red receipt of ${red?.at}: it can be proven; an edited test goes back to the test station (lot station ${name} start test-writer --step <n>, lot revised, tdd red)`,
				),
				accepts: acceptsOf(lot.worktree),
				store: acceptLinesOf(lot.lotFolder),
			}).toEqual(REFUSED)
		})

		it('a case no tdd red ran at this version → exit 2 "run tdd red first", nothing written', async () => {
			const lot = await afterCodeLot()

			const result = await accept({ cwd: lot.worktree, words: [NEGATIVE, REASON] })

			expect({
				exitCode: result.exitCode,
				line: result.output.includes(
					`${NEGATIVE}: no tdd red run at this version; run tdd red first`,
				),
				accepts: acceptsOf(lot.worktree),
				store: acceptLinesOf(lot.lotFolder),
			}).toEqual(REFUSED)
		})
	},
)

/** The negative case rewritten at review: it still fails on the buggy production, it passes on the fix. */
const RESTATED_NEGATIVE_CALL =
	"\tit('minus one plus two → one', () => { expect(add(-1, 2)).toEqual(1) })"

/** A lot whose base holds the buggy production, the fix committed on the lot's branch after its start. */
async function committedFixLot(): Promise<RebuiltLot> {
	const lot = await lotOf({ base: BUGGY, worktree: { [PRODUCTION]: DONE } })
	git({ root: lot.worktree, args: ['add', PRODUCTION] })
	git({
		root: lot.worktree,
		args: ['commit', '-q', '--no-verify', '-m', 'fix(add): sum negatives'],
	})
	return lot
}

/** The evidence reader's line for the negative case whose last refusal is `refusal`: no evidence, what tdd saw. */
function noEvidenceLine(refusal: TddReceipt | undefined): string {
	return `${NEGATIVE}: ${refusal?.reason ?? 'no refusal'} (${refusal?.at ?? 'no refusal'}); an accept records what tdd saw`
}

// the base verdicts are evidence only at the lot base: `--base <ref>` measures from merge-base(HEAD, ref)
describe(
	'tdd red --base <ref> other than the lot base: no base evidence for lot accept',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('the fix committed on the lot branch, a new case written after it, tdd red --base HEAD → refused as proving nothing (no base verdict); lot accept → exit 2, nothing written', async () => {
			const lot = await committedFixLot()
			writeFiles({ root: lot.worktree, files: { [FILE]: testOf([SUM_CALL, NEGATIVE_CALL]) } })
			await tddIn({ cwd: lot.worktree, argv: ['red', '--base', 'HEAD'] })
			const refusal = lastReceiptOf({ worktree: lot.worktree, label: NEGATIVE, kind: 'refused' })

			const result = await accept({ cwd: lot.worktree, words: [NEGATIVE, REASON] })

			expect({
				refusedFor: refusal?.reason,
				marked: refusal?.onLotBase,
				exitCode: result.exitCode,
				line: result.output.includes(noEvidenceLine(refusal)),
				accepts: acceptsOf(lot.worktree),
				store: acceptLinesOf(lot.lotFolder),
			}).toEqual({ refusedFor: PROVES_NOTHING, marked: undefined, ...REFUSED })
		})

		it('the fix committed on the lot branch, a revised case passing on HEAD, tdd red --base HEAD → refused as proving nothing (no base verdict); lot accept → exit 2, nothing written', async () => {
			// the new negative case written after the fix (refused at the lot base), rewritten at review, revised
			const lot = await committedFixLot()
			writeFiles({ root: lot.worktree, files: { [FILE]: testOf([SUM_CALL, NEGATIVE_CALL]) } })
			await tddIn({ cwd: lot.worktree, argv: ['red'], now: FIRST_RED_AT })
			const first = lastReceiptOf({ worktree: lot.worktree, label: NEGATIVE, kind: 'refused' })
			writeFiles({
				root: lot.worktree,
				files: { [FILE]: testOf([SUM_CALL, RESTATED_NEGATIVE_CALL]) },
			})
			const started = runLot({
				cwd: lot.worktree,
				argv: ['station', basename(lot.lotFolder), 'start', 'test-writer'],
				now: TEST_WRITER_START,
			})
			const revised = await lotCommand({
				cwd: lot.worktree,
				argv: ['revised', NEGATIVE, REVISION_REASON],
				now: REVISED_AT,
			})
			await tddIn({ cwd: lot.worktree, argv: ['red', '--base', 'HEAD'] })
			const refusal = lastReceiptOf({ worktree: lot.worktree, label: NEGATIVE, kind: 'refused' })

			const result = await accept({ cwd: lot.worktree, words: [NEGATIVE, REASON] })

			expect({
				setup: [first?.reason, started.exitCode, revised.exitCode],
				refusedAgain: refusal !== undefined && refusal.at !== first?.at,
				refusedFor: refusal?.reason,
				marked: refusal?.onLotBase,
				exitCode: result.exitCode,
				line: result.output.includes(noEvidenceLine(refusal)),
				accepts: acceptsOf(lot.worktree),
				store: acceptLinesOf(lot.lotFolder),
			}).toEqual({
				setup: [AFTER_CODE_VERDICT, 0, 0],
				refusedAgain: true,
				refusedFor: PROVES_NOTHING,
				marked: undefined,
				...REFUSED,
			})
		})
	},
)

describe("lot accept --by: a person's signature", { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it("--by in the lot's worktree → exit 2: run it from the main checkout, nothing written", async () => {
		const lot = await afterCodeLot()
		await tddIn({ cwd: lot.worktree, argv: ['red'] })

		const result = await accept({
			cwd: lot.worktree,
			words: [NEGATIVE, REASON, '--by', PERSON, '--lot', basename(lot.lotFolder)],
		})

		expect({
			exitCode: result.exitCode,
			line: result.output.includes(
				`lot accept --by is a person's signature: run it from the main checkout ${lot.start.repository} of the lot's repository`,
			),
			accepts: acceptsOf(lot.worktree),
			store: acceptLinesOf(lot.lotFolder),
		}).toEqual(REFUSED)
	})

	it("from the main checkout → exit 0: the worktree's entry, a person store line at the case's hashes", async () => {
		const lot = await afterCodeLot()
		await tddIn({ cwd: lot.worktree, argv: ['red'] })
		const refusal = lastReceiptOf({ worktree: lot.worktree, label: NEGATIVE, kind: 'refused' })

		const result = await accept({
			cwd: lot.start.repository,
			words: [NEGATIVE, REASON, '--by', PERSON, '--lot', basename(lot.lotFolder)],
		})

		expect({
			exitCode: result.exitCode,
			accepts: acceptsOf(lot.worktree),
			store: acceptLinesOf(lot.lotFolder),
		}).toEqual({
			exitCode: 0,
			accepts: [{ case: NEGATIVE, reason: expect.stringContaining(REASON) }],
			store: [
				expect.objectContaining({
					kind: 'accept',
					case: NEGATIVE,
					caseHash: refusal?.caseHash,
					fileHash: sha256Of(join(lot.worktree, FILE)),
					evidence: 'person',
					by: PERSON,
					at: TDD_NOW.toISOString(),
				}),
			],
		})
	})

	it.each([
		{
			row: 'a fresh clone naming the lot folder by path',
			place: (lot: RebuiltLot) =>
				cloneRepository({
					origin: lot.start.repository,
					into: join(lot.start.workspace.workspace, 'fresh-clone'),
				}),
		},
		{
			row: 'a git init repository naming the lot folder by path',
			place: (lot: RebuiltLot) =>
				initializeRepository({
					root: join(lot.start.workspace.workspace, 'other-repository'),
					files: { 'package.json': '{ "name": "other", "type": "module" }\n' },
				}),
		},
		{
			row: "a review throwaway of the lot (the lot's workplace)",
			place: (lot: RebuiltLot) =>
				reviewThrowawayOf({ lot, files: { [FILE]: testOf([SUM_CALL, NEGATIVE_CALL]) } }),
		},
		{
			row: 'another linked worktree of the repository',
			place: (lot: RebuiltLot) => {
				const path = join(lot.start.workspace.workspace, 'other-linked')
				git({
					root: lot.start.repository,
					args: ['worktree', 'add', '-q', '-b', 'other-work', path, lot.start.workspace.commit],
				})
				return path
			},
		},
	])(
		'--by from $row → exit 2: run it from the main checkout, nothing written',
		async ({ place }) => {
			const lot = await afterCodeLot()
			await tddIn({ cwd: lot.worktree, argv: ['red'] })
			const cwd = place(lot)

			const result = await accept({
				cwd,
				words: [NEGATIVE, REASON, '--by', PERSON, '--lot', lot.lotFolder],
			})

			expect({
				exitCode: result.exitCode,
				line: result.output.includes(
					`lot accept --by is a person's signature: run it from the main checkout ${lot.start.repository} of the lot's repository`,
				),
				accepts: acceptsOf(lot.worktree),
				store: acceptLinesOf(lot.lotFolder),
			}).toEqual(REFUSED)
		},
	)

	it.each([{ signer: 'lot-session' }, { signer: 'test-writer' }])(
		"--by $signer from the main checkout → exit 2: a lot session accepts without --by, in the lot's worktree; nothing written",
		async ({ signer }) => {
			const lot = await afterCodeLot()
			await tddIn({ cwd: lot.worktree, argv: ['red'] })

			const result = await accept({
				cwd: lot.start.repository,
				words: [NEGATIVE, REASON, '--by', signer, '--lot', basename(lot.lotFolder)],
			})

			expect({
				exitCode: result.exitCode,
				line: result.output.includes(
					`lot accept --by ${signer}: a lot session accepts without --by, in the lot's worktree: cd ${lot.worktree} && npx --no-install dialecte lot accept ${shellWord(NEGATIVE)} ${shellWord(REASON)}`,
				),
				accepts: acceptsOf(lot.worktree),
				store: acceptLinesOf(lot.lotFolder),
			}).toEqual(REFUSED)
		},
	)

	it.each([{ signer: 'orchestrator' }, { signer: 'Orchestrator' }])(
		'--by $signer from the main checkout → exit 2: a case with no engine evidence is accepted by a person, from the main checkout; nothing written',
		async ({ signer }) => {
			const lot = await afterCodeLot()
			await tddIn({ cwd: lot.worktree, argv: ['red'] })

			const result = await accept({
				cwd: lot.start.repository,
				words: [NEGATIVE, REASON, '--by', signer, '--lot', basename(lot.lotFolder)],
			})

			expect({
				exitCode: result.exitCode,
				line: result.output.includes(
					`lot accept --by ${signer}: a case with no engine evidence is accepted by a person, from the main checkout: cd ${lot.start.repository} && npx --no-install dialecte lot accept ${shellWord(NEGATIVE)} ${shellWord(REASON)} --by <person> --lot ${basename(lot.lotFolder)}`,
				),
				accepts: acceptsOf(lot.worktree),
				store: acceptLinesOf(lot.lotFolder),
			}).toEqual(REFUSED)
		},
	)
})

/**
 * A second module of the lot, proven first with a helper file its green adds; the helper then dropped, so a later green
 * stands at code put back and is flagged rollback (the rollback row of RA).
 */
const TWICE = 'src/dataflow/twice.ts'
const TWICE_FILE = 'src/dataflow/twice.test.ts'
const HELPER = 'src/dataflow/helper.ts'
const TWICE_STUB =
	"export function twice(value: number): number {\n\tthrow new Error('not implemented: twice')\n}\n"
const TWICE_HELPED =
	"import { double } from './helper.ts'\n\nexport function twice(value: number): number {\n\treturn double(value)\n}\n"
const TWICE_INLINE = 'export function twice(value: number): number {\n\treturn value * 2\n}\n'
const HELPER_CODE = 'export function double(value: number): number {\n\treturn value * 2\n}\n'
const TWICE_TEST = [
	"import { twice } from './twice.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('twice', () => {",
	"\tit('twice three → six', () => { expect(twice(3)).toBe(6) })",
	'})',
	'',
].join('\n')

/** The time of the negative case's green, after its red and before a test-writer starts (RA rows). */
const GREEN_AT = new Date('2026-11-24T09:35:00.000Z')

/** The shape of a case with a red receipt, built with the real verbs, and what the door's line is filled from. */
type RedShape = {
	/** The receipts that make the shape, as the row reads them. */
	setup: unknown
	/** The `at` of the case's last red. */
	at: string
	/** The `at` of the last proof after it, for `proven`. */
	provenAt?: string
}

/** `lot accept <NEGATIVE> --by PERSON` from the main checkout, compared with the door's line of `key` filled. */
async function expectRefusedAtDoor(params: {
	lot: RebuiltLot
	shape: RedShape
	key: keyof typeof PERSON_ACCEPT_RED_REFUSALS
	setup: unknown
}): Promise<void> {
	const { lot, shape } = params
	const name = basename(lot.lotFolder)
	const acceptsBefore = acceptsOf(lot.worktree)

	const result = await accept({
		cwd: lot.start.repository,
		words: [NEGATIVE, REASON, '--by', PERSON, '--lot', name],
	})

	expect({
		setup: shape.setup,
		exitCode: result.exitCode,
		line: result.output.includes(
			fillMessage({
				template: PERSON_ACCEPT_RED_REFUSALS[params.key],
				values: {
					who: PERSON,
					case: shellWord(NEGATIVE),
					file: shellWord(FILE),
					root: shellWord(lot.worktree),
					lot: shellWord(name),
					at: shape.at,
					provenAt: shape.provenAt ?? '',
				},
			}),
		),
		accepts: acceptsOf(lot.worktree),
		store: acceptLinesOf(lot.lotFolder),
	}).toEqual({
		setup: params.setup,
		exitCode: 2,
		line: true,
		accepts: acceptsBefore,
		store: [],
	})
}

/** The negative case red on the buggy production at `FIRST_RED_AT`: a test-first red. */
async function redLot(): Promise<{ lot: RebuiltLot; red: TddReceipt | undefined }> {
	const lot = await lotOf({
		base: BUGGY,
		worktree: { [PRODUCTION]: BUGGY, [FILE]: testOf([SUM_CALL, NEGATIVE_CALL]) },
	})
	await tddIn({ cwd: lot.worktree, argv: ['red'], now: FIRST_RED_AT })
	return { lot, red: lastReceiptOf({ worktree: lot.worktree, label: NEGATIVE, kind: 'red' }) }
}

/** The red lot made green: the fix written, `tdd green` at `GREEN_AT`. */
async function greenLot(): Promise<{
	lot: RebuiltLot
	red: TddReceipt | undefined
	green: TddReceipt | undefined
}> {
	const { lot, red } = await redLot()
	writeFiles({ root: lot.worktree, files: { [PRODUCTION]: DONE } })
	await tddIn({ cwd: lot.worktree, argv: ['green'], now: GREEN_AT })
	return {
		lot,
		red,
		green: lastReceiptOf({ worktree: lot.worktree, label: NEGATIVE, kind: 'green' }),
	}
}

/** The negative case weakened at review, a test-writer started and the case revised in it. */
async function revisedAfterEdit(lot: RebuiltLot): Promise<number[]> {
	writeFiles({ root: lot.worktree, files: { [FILE]: testOf([SUM_CALL, EDITED_NEGATIVE_CALL]) } })
	const started = runLot({
		cwd: lot.worktree,
		argv: ['station', basename(lot.lotFolder), 'start', 'test-writer'],
		now: TEST_WRITER_START,
	})
	const revised = await lotCommand({
		cwd: lot.worktree,
		argv: ['revised', NEGATIVE, REVISION_REASON],
		now: REVISED_AT,
	})
	return [started.exitCode, revised.exitCode]
}

/** The newest receipt of the negative case, whatever its kind. */
function lastNegativeReceipt(worktree: string): TddReceipt | undefined {
	const ledger = readLedger(worktree)
	if ('failure' in ledger) return undefined
	return ledger.entries
		.filter(
			(entry): entry is TddReceipt =>
				'name' in entry && `${entry.file}::${entry.name}` === NEGATIVE,
		)
		.at(-1)
}

/**
 * The negative case red, weakened at review and revised, then refused by tdd red as passing on the base too; `seen` the
 * station and revision exit codes and the refusal's reason.
 */
async function weakenedPassingOnBase(): Promise<{
	lot: RebuiltLot
	red: TddReceipt | undefined
	seen: unknown[]
}> {
	const { lot, red } = await redLot()
	const codes = await revisedAfterEdit(lot)
	await tddIn({ cwd: lot.worktree, argv: ['red'] })
	const refusal = lastReceiptOf({ worktree: lot.worktree, label: NEGATIVE, kind: 'refused' })
	return { lot, red, seen: [...codes, refusal?.reason] }
}

describe(
	'lot accept --by on a case with a red receipt: refused at the door, naming its route (RA)',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each([
			{
				row: 'a red on the buggy production, its green owed (test-first)',
				build: async (): Promise<{ lot: RebuiltLot; shape: RedShape }> => {
					const { lot, red } = await redLot()
					return { lot, shape: { setup: red?.kind, at: red?.at ?? 'no red' } }
				},
				setup: 'red',
			},
			{
				row: 'a test-after case revised in a test-writer, red on the lot base at this version',
				build: async (): Promise<{ lot: RebuiltLot; shape: RedShape }> => {
					const lot = await afterCodeLot()
					await tddIn({ cwd: lot.worktree, argv: ['red'], now: FIRST_RED_AT })
					const afterCode = lastReceiptOf({
						worktree: lot.worktree,
						label: NEGATIVE,
						kind: 'refused',
					})
					const started = runLot({
						cwd: lot.worktree,
						argv: ['station', basename(lot.lotFolder), 'start', 'test-writer'],
						now: TEST_WRITER_START,
					})
					const revised = await lotCommand({
						cwd: lot.worktree,
						argv: ['revised', NEGATIVE, REVISION_REASON],
						now: REVISED_AT,
					})
					await tddIn({ cwd: lot.worktree, argv: ['red'] })
					const red = lastReceiptOf({ worktree: lot.worktree, label: NEGATIVE, kind: 'red' })
					return {
						lot,
						shape: {
							setup: [afterCode?.reason, started.exitCode, revised.exitCode, red?.flags],
							at: red?.at ?? 'no red',
						},
					}
				},
				setup: [AFTER_CODE_VERDICT, 0, 0, expect.arrayContaining([RED_ON_BASE_FLAG])],
			},
		])('$row → exit 2, redHere: tdd green proves it; nothing written', async ({ build, setup }) => {
			const { lot, shape } = await build()

			await expectRefusedAtDoor({ lot, shape, key: 'redHere', setup })
		})

		it('a red, then a green flagged rollback (a file a green added put back at its base content) → exit 2, redHere: the rolled-back green is no proof; nothing written', async () => {
			const lot = await lotOf({
				base: BUGGY,
				worktree: { [PRODUCTION]: BUGGY, [TWICE]: TWICE_STUB, [TWICE_FILE]: TWICE_TEST },
			})
			await tddIn({ cwd: lot.worktree, argv: ['red', TWICE_FILE], now: FIRST_RED_AT })
			writeFiles({ root: lot.worktree, files: { [TWICE]: TWICE_HELPED, [HELPER]: HELPER_CODE } })
			await tddIn({ cwd: lot.worktree, argv: ['green', TWICE_FILE], now: GREEN_AT })
			writeFiles({ root: lot.worktree, files: { [FILE]: testOf([SUM_CALL, NEGATIVE_CALL]) } })
			await tddIn({ cwd: lot.worktree, argv: ['red', FILE], now: TEST_WRITER_START })
			const red = lastReceiptOf({ worktree: lot.worktree, label: NEGATIVE, kind: 'red' })
			unlinkSync(join(lot.worktree, HELPER))
			writeFiles({ root: lot.worktree, files: { [TWICE]: TWICE_INLINE, [PRODUCTION]: DONE } })
			await tddIn({ cwd: lot.worktree, argv: ['green', FILE] })
			const green = lastReceiptOf({ worktree: lot.worktree, label: NEGATIVE, kind: 'green' })
			const name = basename(lot.lotFolder)

			const result = await accept({
				cwd: lot.start.repository,
				words: [NEGATIVE, REASON, '--by', PERSON, '--lot', name],
			})

			// the door's structure first: refused, nothing written; its line, read from the registry, after
			expect({
				setup: [red?.kind, green?.flags],
				exitCode: result.exitCode,
				accepts: acceptsOf(lot.worktree),
				store: acceptLinesOf(lot.lotFolder),
			}).toEqual({
				setup: ['red', expect.arrayContaining(['rollback'])],
				exitCode: 2,
				accepts: undefined,
				store: [],
			})
			expect(
				result.output.includes(
					fillMessage({
						template: PERSON_ACCEPT_RED_REFUSALS.redHere,
						values: {
							who: PERSON,
							case: shellWord(NEGATIVE),
							file: shellWord(FILE),
							root: shellWord(lot.worktree),
							lot: shellWord(name),
							at: red?.at ?? 'no red',
						},
					}),
				),
			).toBe(true)
		})

		it.each([
			{
				row: 'a red, then the case edited',
				build: async (): Promise<{ lot: RebuiltLot; shape: RedShape }> => {
					const { lot, red } = await redLot()
					writeFiles({
						root: lot.worktree,
						files: { [FILE]: testOf([SUM_CALL, EDITED_NEGATIVE_CALL]) },
					})
					return { lot, shape: { setup: red?.kind, at: red?.at ?? 'no red' } }
				},
				setup: 'red',
			},
			{
				row: 'a red then a green, then the case edited',
				build: async (): Promise<{ lot: RebuiltLot; shape: RedShape }> => {
					const { lot, red, green } = await greenLot()
					writeFiles({
						root: lot.worktree,
						files: { [FILE]: testOf([SUM_CALL, EDITED_NEGATIVE_CALL]) },
					})
					return {
						lot,
						shape: { setup: [red?.kind, green?.kind], at: red?.at ?? 'no red' },
					}
				},
				setup: ['red', 'green'],
			},
			{
				row: 'a red then a green, the case edited and recorded revised, then its revised entry removed (the revised receipt no longer counts)',
				build: async (): Promise<{ lot: RebuiltLot; shape: RedShape }> => {
					const { lot, red } = await greenLot()
					const codes = await revisedAfterEdit(lot)
					await tddIn({ cwd: lot.worktree, argv: ['red'] })
					const revised = lastReceiptOf({
						worktree: lot.worktree,
						label: NEGATIVE,
						kind: 'revised',
					})
					const removed = await lotCommand({
						cwd: lot.worktree,
						argv: ['revised', '--remove', NEGATIVE],
						now: TDD_NOW,
					})
					return {
						lot,
						shape: {
							setup: [...codes, revised?.kind, removed.exitCode],
							at: red?.at ?? 'no red',
						},
					}
				},
				setup: [0, 0, 'revised', 0],
			},
		])(
			'$row → exit 2, editedSince: put the test file back or revise and red; nothing written',
			async ({ build, setup }) => {
				const { lot, shape } = await build()

				await expectRefusedAtDoor({ lot, shape, key: 'editedSince', setup })
			},
		)

		it.each([
			{
				row: 'a red then a green at this version',
				build: async (): Promise<{ lot: RebuiltLot; shape: RedShape }> => {
					const { lot, red, green } = await greenLot()
					return {
						lot,
						shape: {
							setup: [red?.kind, green?.kind],
							at: red?.at ?? 'no red',
							provenAt: green?.at ?? 'no green',
						},
					}
				},
				setup: ['red', 'green'],
			},
			{
				row: 'a red then a green, the case edited, revised in a test-writer and recorded revised by tdd red',
				build: async (): Promise<{ lot: RebuiltLot; shape: RedShape }> => {
					const { lot, red } = await greenLot()
					const codes = await revisedAfterEdit(lot)
					await tddIn({ cwd: lot.worktree, argv: ['red'] })
					const revised = lastReceiptOf({
						worktree: lot.worktree,
						label: NEGATIVE,
						kind: 'revised',
					})
					return {
						lot,
						shape: {
							setup: [...codes, revised?.kind],
							at: red?.at ?? 'no red',
							provenAt: revised?.at ?? 'no revised receipt',
						},
					}
				},
				setup: [0, 0, 'revised'],
			},
		])(
			'$row → exit 2, proven: an accept adds nothing; nothing written',
			async ({ build, setup }) => {
				const { lot, shape } = await build()

				await expectRefusedAtDoor({ lot, shape, key: 'proven', setup })
			},
		)

		it.each([
			{
				row: 'a red, the case weakened and revised, tdd red refused it as passing on the base too',
				build: async (): Promise<{ lot: RebuiltLot; shape: RedShape }> => {
					const { lot, red, seen } = await weakenedPassingOnBase()
					return { lot, shape: { setup: seen, at: red?.at ?? 'no red' } }
				},
				setup: [0, 0, BASE_TOO_AFTER_RED],
			},
			{
				row: 'the same, then a tdd green refused',
				build: async (): Promise<{ lot: RebuiltLot; shape: RedShape }> => {
					const { lot, red, seen } = await weakenedPassingOnBase()
					await tddIn({ cwd: lot.worktree, argv: ['green'] })
					return {
						lot,
						shape: {
							setup: [...seen, lastNegativeReceipt(lot.worktree)?.reason],
							at: red?.at ?? 'no red',
						},
					}
				},
				setup: [
					0,
					0,
					BASE_TOO_AFTER_RED,
					fillMessage({ template: OPEN_NOTE_SELF, values: { state: OPEN_NOTE_STATES.open } }),
				],
			},
		])(
			'$row → exit 2, passesOnBaseAfterRed: put the test file back or make it fail; nothing written',
			async ({ build, setup }) => {
				const { lot, shape } = await build()

				await expectRefusedAtDoor({ lot, shape, key: 'passesOnBaseAfterRed', setup })
			},
		)
	},
)

describe('lot accept --remove', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it('an accepted case removed → the lot.json entry dropped (the list left out), a removed store line appended', async () => {
		const lot = await existingBehaviourLot()
		await tddIn({ cwd: lot.worktree, argv: ['red'] })
		await accept({ cwd: lot.worktree, words: [DOUBLE, REASON] })

		const result = await accept({ cwd: lot.worktree, words: ['--remove', DOUBLE] })

		expect({
			exitCode: result.exitCode,
			accepts: acceptsOf(lot.worktree),
			store: acceptLinesOf(lot.lotFolder),
		}).toEqual({
			exitCode: 0,
			accepts: undefined,
			store: [
				expect.objectContaining({ kind: 'accept', case: DOUBLE, evidence: 'base' }),
				expect.objectContaining({ kind: 'removed', case: DOUBLE, at: TDD_NOW.toISOString() }),
			],
		})
	})
})

describe(
	'tdd red and an accepted case whose file changed around it',
	{ timeout: HELPER_SCENARIO_TIMEOUT },
	() => {
		it('a sibling case of the file edited → tdd red appends a confirmed line at the same case hash and the new file bytes', async () => {
			const lot = await existingBehaviourLot()
			await tddIn({ cwd: lot.worktree, argv: ['red'] })
			const refusal = lastReceiptOf({ worktree: lot.worktree, label: DOUBLE, kind: 'refused' })
			await accept({ cwd: lot.worktree, words: [DOUBLE, REASON] })
			writeFiles({
				root: lot.worktree,
				files: { [FILE]: testOf([SUM_CALL, DOUBLE_CALL, NEGATIVE_CALL]) },
			})

			await tddIn({ cwd: lot.worktree, argv: ['red'] })

			expect(acceptLinesOf(lot.lotFolder)).toEqual([
				expect.objectContaining({ kind: 'accept', case: DOUBLE, evidence: 'base' }),
				expect.objectContaining({
					kind: 'confirmed',
					case: DOUBLE,
					caseHash: refusal?.caseHash,
					fileHash: sha256Of(join(lot.worktree, FILE)),
				}),
			])
		})

		it('the accepted case itself edited → no confirmed line: its evidence is of another version', async () => {
			const lot = await existingBehaviourLot()
			await tddIn({ cwd: lot.worktree, argv: ['red'] })
			await accept({ cwd: lot.worktree, words: [DOUBLE, REASON] })
			writeFiles({ root: lot.worktree, files: { [FILE]: testOf([SUM_CALL, EDITED_DOUBLE_CALL]) } })

			await tddIn({ cwd: lot.worktree, argv: ['red'] })

			expect(acceptLinesOf(lot.lotFolder).map((line) => line.kind)).toEqual(['accept'])
		})
	},
)
