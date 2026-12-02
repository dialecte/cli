/**
 * Files in the worktree are never trusted: an `accept` or `revised` entry of
 * `lot.json` counts only when the lot store holds its evidence line and that evidence still holds now. A hand-written
 * entry (no store line), an accept whose store line names another version of the case, a revision whose test-writer
 * station run the store does not hold (no such start, or a revision written after that run ended), or any entry of a
 * package that reaches no lot store, is shown (`accept without evidence: <why>`, `revised without its test station:
 * <why>`) and never counted by `tdd red`, `tdd green`, `tdd status`, the gate's `tdd` step, the commit hook's and the
 * hand-over card. A store-backed accept counts; a person accept counts and is flagged `accepted by <who> without
 * evidence`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { TDD_NOW } from '../../test/carry-workspace.constants.ts'
import { runHookIn } from '../../test/gate-hook.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { noRepositoryCli } from '../../test/repository-cli-probe.ts'
import { git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { HANDOVER_CASE_TIMEOUT, HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { LOT_FILE } from '../lib/worktree/worktree.constants.ts'
import { runGate } from './gate.ts'
import { runHandover } from './handover.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'
import type { LotsFile } from '../lib/handover/handover.types.ts'
import type { TddReceipt } from '../lib/tdd/tdd.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/**
 * The bound of one vitest run of a scratch lot (`tdd red`, `green`, `status`, a gate's or a hook's `tdd` step, a base
 * run included): the share `HELPER_SCENARIO_TIMEOUT` gives each of its four runs. A guard against a hang, never a
 * measure of speed.
 */
const VITEST_RUN_BOUND_MS = HELPER_SCENARIO_TIMEOUT / 4

/** The bound of a case of `runs` vitest runs, one more for the lot's setup (`lot start`, worktree, links). */
function boundOf(runs: number): number {
	return (runs + 1) * VITEST_RUN_BOUND_MS
}

/**
 * The bound of a case that also writes a hand-over card (`HANDOVER_CASE_TIMEOUT`) after `runs` vitest runs.
 * A run counts each vitest start: `tdd red`, `green`, `status`, a gate's or hook's `tdd` step, and the case listing
 * `lot accept` makes in the lot's worktree.
 */
function cardBoundOf(runs: number): number {
	return boundOf(runs) + HANDOVER_CASE_TIMEOUT
}

/** The store file `lot revised` appends its evidence to (design A2; its `STORE_FILES` key is the implementer's). */
const REVISIONS_FILE = 'revisions.jsonl'
/** The store file `lot accept` appends its evidence to (design A1). */
const ACCEPTS_FILE = 'accepts.jsonl'

const FILE = 'src/dataflow/add.test.ts'
const PRODUCTION = 'src/dataflow/add.ts'
const DONE =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
/** Wrong for a negative left operand. */
const BUGGY =
	'export function add(left: number, right: number): number {\n\treturn Math.abs(left) + right\n}\n'
const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const SUM_CALL = "\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3) })"
const DOUBLE_CALL = "\tit('two plus two → four', () => { expect(add(2, 2)).toBe(4) })"
const EDITED_DOUBLE_CALL = "\tit('two plus two → four', () => { expect(add(2, 2)).toEqual(4) })"
const NEGATIVE_CALL = "\tit('minus one plus two → one', () => { expect(add(-1, 2)).toBe(1) })"
const DOUBLE = `${FILE}::add > two plus two → four`
const NEGATIVE = `${FILE}::add > minus one plus two → one`
const REASON = 'doubling was already right'
const PERSON = 'Ada Lovelace'

const UNVERIFIED_ACCEPT = 'accept without evidence: '
const UNVERIFIED_REVISION = 'revised without its test station: '
/** The `<why>` of each row: the wording this station pins (the design names the rows, not their words). */
const WHY = {
	noAcceptLine: 'the lot store holds no accept line for it',
	caseChanged: 'its evidence is of another version of the case',
	noLotStore: 'no lot store is reachable from this package',
	noRevisionLine: 'the lot store holds no revision line for it',
	startNotInEvents: (start: string) => `no test-writer start at ${start} in the lot's events`,
	afterEnd: (params: { start: string; end: string; at: string }) =>
		`the test-writer run started ${params.start} ended at ${params.end}, before the revision (${params.at})`,
}
const PERSON_FLAG = `accepted by ${PERSON} without evidence`

/** A test file of `describe('add')` holding the calls. */
function testOf(calls: string[]): string {
	return [
		"import { add } from './add.ts'",
		"import { describe, expect, it } from 'vitest'",
		"describe('add', () => {",
		...calls,
		'})',
		'',
	].join('\n')
}

const BASE_TEST = testOf([SUM_CALL])
const DOUBLE_TEST = testOf([SUM_CALL, DOUBLE_CALL])

/** A real lot whose base holds the sum, done; its worktree adds the double case (passing on the base). */
function existingBehaviourLot(): Promise<RebuiltLot> {
	return rebuiltLot({
		committed: { [PRODUCTION]: DONE, [FILE]: BASE_TEST },
		source: { canned: true },
		rebuilt: { [FILE]: DOUBLE_TEST },
		from: false,
	})
}

/** A real lot whose new negative case passes on the fix and fails on the buggy base: written after the code. */
function afterCodeLot(): Promise<RebuiltLot> {
	return rebuiltLot({
		committed: { [PRODUCTION]: BUGGY, [FILE]: BASE_TEST },
		source: { canned: true },
		rebuilt: { [PRODUCTION]: DONE, [FILE]: testOf([SUM_CALL, NEGATIVE_CALL]) },
		from: false,
	})
}

/** The `lot.json` of a package root holding `entries`. */
function declare(params: { root: string; entries: Record<string, unknown> }): void {
	writeFiles({ root: params.root, files: { [LOT_FILE]: JSON.stringify(params.entries) } })
}

/** The first line of `output` that names `label` (the double case unless said). */
function lineOf(output: string, label: string = DOUBLE): string {
	return output.split('\n').find((line) => line.includes(label)) ?? 'no line names the case'
}

/** The tdd step's line of a gate's output. */
function tddStepOf(output: string): string {
	return output.split('\n').find((line) => /^(ok|FAIL|skip) +tdd /.test(line)) ?? 'no tdd step'
}

/** The kinds of the case's receipts in a worktree's ledger, oldest first. */
function kindsOf(root: string, label: string = DOUBLE): string[] {
	const ledger = readLedger(root)
	if ('failure' in ledger) return []
	return ledger.entries
		.filter(
			(entry): entry is TddReceipt =>
				entry.kind !== 'freeze' && `${entry.file}::${entry.name}` === label,
		)
		.map((entry) => entry.kind)
}

/** The lines of a store file of the lot, parsed; none when absent. */
function storeLinesOf(params: { lotFolder: string; file: string }): Array<Record<string, unknown>> {
	const path = join(params.lotFolder, params.file)
	if (!existsSync(path)) return []
	return readFileSync(path, 'utf8')
		.split('\n')
		.filter((line) => line.trim() !== '')
		.map((line) => JSON.parse(line) as Record<string, unknown>)
}

/** A revision line appended to the lot store as `lot revised` would write it (a fixture, not a verb). */
function appendRevisionLine(params: { lotFolder: string; at: string; start: string }): void {
	const line = { entry: DOUBLE, reason: REASON, at: params.at, station: { start: params.start } }
	const path = join(params.lotFolder, REVISIONS_FILE)
	writeFileSync(
		path,
		`${existsSync(path) ? readFileSync(path, 'utf8') : ''}${JSON.stringify(line)}\n`,
	)
}

/** The card's tdd section: from its `├─ tdd` rule to the next rule (the gate rows above it left out). */
function tddSectionOf(card: string): string {
	const lines = card.split('\n')
	const start = lines.findIndex((line) => line.startsWith('├─ tdd '))
	if (start < 0) return ''
	const end = lines.findIndex((line, index) => index > start && /^[├└]─/.test(line))
	return lines.slice(start + 1, end < 0 ? undefined : end).join('\n')
}

/** The hand-over card of `repository` (the lot's worktree unless said), its one lot the `src/` paths. */
function cardOf(params: { lot: RebuiltLot; repository?: string }): string {
	const repository = params.repository ?? params.lot.worktree
	const out = temporaryFolder('dialecte-unverified-card-')
	const lotsPath = join(out, 'lots.json')
	const lotsFile: LotsFile = {
		repository,
		branch: git({ root: repository, args: ['rev-parse', '--abbrev-ref', 'HEAD'] }).trim(),
		head: git({ root: repository, args: ['rev-parse', 'HEAD'] }).trim(),
		lots: [{ paths: ['src/'], message: 'feat(dataflow): add sums' }],
	}
	writeFileSync(lotsPath, JSON.stringify(lotsFile))
	return runHandover({
		probe: noRepositoryCli,
		argv: [lotsPath],
		cliPath: '/opt/dialecte/dist/cli.js',
		now: TDD_NOW,
		columns: 400,
	}).output
}

describe('a hand-written accept entry in a lot (no store line)', () => {
	it(
		'tdd red, tdd status, tdd green, the gate and the hook show it with its why, naming the case, and never count it',
		async () => {
			const lot = await existingBehaviourLot()
			declare({ root: lot.worktree, entries: { accept: [{ case: DOUBLE, reason: REASON }] } })
			const shown = `${UNVERIFIED_ACCEPT}${WHY.noAcceptLine}`

			const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })
			const status = await tddIn({ cwd: lot.worktree, argv: ['status'] })
			const green = await tddIn({ cwd: lot.worktree, argv: ['green'] })
			const gate = await runGate({ cwd: lot.worktree, argv: [] })
			git({ root: lot.worktree, args: ['add', '-A'] })
			const hook = await runHookIn({ cwd: lot.worktree })

			expect({
				red: lineOf(red.output),
				redCounted: red.output.includes(' 1 accepted'),
				status: lineOf(status.output),
				green: lineOf(green.output),
				receipts: kindsOf(lot.worktree),
				gate: tddStepOf(gate.output),
				gateCase: lineOf(gate.output),
				hook: tddStepOf(hook.output),
				hookCase: lineOf(hook.output),
			}).toEqual({
				red: expect.stringContaining(shown),
				redCounted: false,
				status: expect.stringContaining(shown),
				green: expect.stringMatching(new RegExp(`^refused .*${escaped(shown)}`)),
				receipts: expect.not.arrayContaining(['accepted']),
				gate: expect.stringMatching(/^FAIL +tdd /),
				gateCase: expect.stringContaining(shown),
				hook: expect.stringMatching(/^FAIL +tdd /),
				hookCase: expect.stringContaining(shown),
			})
		},
		boundOf(5),
	)

	it(
		'the hand-over card shows it with its why and its count leaves it out',
		async () => {
			const lot = await existingBehaviourLot()
			declare({ root: lot.worktree, entries: { accept: [{ case: DOUBLE, reason: REASON }] } })
			await tddIn({ cwd: lot.worktree, argv: ['red'] })
			await runGate({ cwd: lot.worktree, argv: [] })

			const card = cardOf({ lot })

			expect({
				shown: lineOf(tddSectionOf(card)),
				counted: /\b1 accepted\b/.test(tddSectionOf(card)),
			}).toEqual({
				shown: expect.stringContaining(`${UNVERIFIED_ACCEPT}${WHY.noAcceptLine}`),
				counted: false,
			})
		},
		cardBoundOf(2),
	)
})

describe('a store-backed accept (the positive control)', () => {
	it(
		'accepted by lot accept on the base verdict → its store line; the gate and the hook count it: ok tdd, 1 accepted',
		async () => {
			const lot = await existingBehaviourLot()
			await tddIn({ cwd: lot.worktree, argv: ['red'] })
			await lotCommand({ cwd: lot.worktree, argv: ['accept', DOUBLE, REASON], now: TDD_NOW })
			await tddIn({ cwd: lot.worktree, argv: ['red'] })

			const gate = await runGate({ cwd: lot.worktree, argv: [] })
			git({ root: lot.worktree, args: ['add', '-A'] })
			const hook = await runHookIn({ cwd: lot.worktree })

			expect({
				store: storeLinesOf({ lotFolder: lot.lotFolder, file: ACCEPTS_FILE }).map(
					(line) => line.evidence,
				),
				gate: tddStepOf(gate.output),
				hook: tddStepOf(hook.output),
			}).toEqual({
				store: ['base'],
				gate: 'ok    tdd  2 case(s) of the change: 1 unchanged, 1 accepted',
				hook: 'ok    tdd  2 case(s) of the change: 1 unchanged, 1 accepted',
			})
		},
		boundOf(5),
	)
})

describe('a card with no worktree of the lot reachable (fail closed)', () => {
	it(
		"a store-backed accept the worktree's gate counts → the card of the same tree moved off the path the lot names counts no accept",
		async () => {
			const lot = await existingBehaviourLot()
			await tddIn({ cwd: lot.worktree, argv: ['red'] })
			await lotCommand({ cwd: lot.worktree, argv: ['accept', DOUBLE, REASON], now: TDD_NOW })
			await tddIn({ cwd: lot.worktree, argv: ['red'] })
			const gate = await runGate({ cwd: lot.worktree, argv: [] })
			// the identity still names the old path: no worktree of the lot is reachable from the card's repository
			const moved = join(lot.start.workspace.workspace, 'moved-worktree')
			git({ root: lot.start.repository, args: ['worktree', 'move', lot.worktree, moved] })

			const card = cardOf({ lot, repository: moved })

			expect({
				store: storeLinesOf({ lotFolder: lot.lotFolder, file: ACCEPTS_FILE }).map(
					(line) => line.evidence,
				),
				gateInWorktree: tddStepOf(gate.output),
				countedWithout: /\b1 accepted\b/.test(tddSectionOf(card)),
				shownWithout: lineOf(tddSectionOf(card)),
			}).toEqual({
				store: ['base'],
				gateInWorktree: 'ok    tdd  2 case(s) of the change: 1 unchanged, 1 accepted',
				countedWithout: false,
				shownWithout: expect.stringContaining(UNVERIFIED_ACCEPT),
			})
		},
		cardBoundOf(5),
	)
})

describe('a person accept', () => {
	it(
		'signed from the main checkout → counted, and flagged accepted by <who> without evidence by tdd status, the gate and the card',
		async () => {
			const lot = await afterCodeLot()
			await tddIn({ cwd: lot.worktree, argv: ['red'] })
			await lotCommand({
				cwd: lot.start.repository,
				argv: ['accept', NEGATIVE, REASON, '--by', PERSON, '--lot', basename(lot.lotFolder)],
				now: TDD_NOW,
			})
			await tddIn({ cwd: lot.worktree, argv: ['red'] })

			const status = await tddIn({ cwd: lot.worktree, argv: ['status'] })
			const gate = await runGate({ cwd: lot.worktree, argv: [] })
			const card = cardOf({ lot })

			expect({
				status: lineOf(status.output, NEGATIVE),
				gate: tddStepOf(gate.output),
				gateFlag: gate.output.includes(PERSON_FLAG),
				cardFlag: card.includes(PERSON_FLAG),
			}).toEqual({
				status: expect.stringContaining(PERSON_FLAG),
				gate: expect.stringMatching(/^ok +tdd .*1 accepted/),
				gateFlag: true,
				cardFlag: true,
			})
		},
		cardBoundOf(5),
	)
})

describe('an accept whose evidence names another version of the case', () => {
	it(
		'accepted on the base verdict, then the case edited → tdd red shows it with its why, records no accepted receipt',
		async () => {
			const lot = await existingBehaviourLot()
			await tddIn({ cwd: lot.worktree, argv: ['red'] })
			await lotCommand({ cwd: lot.worktree, argv: ['accept', DOUBLE, REASON], now: TDD_NOW })
			writeFiles({ root: lot.worktree, files: { [FILE]: testOf([SUM_CALL, EDITED_DOUBLE_CALL]) } })

			const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })

			expect({
				line: lineOf(red.output),
				receipts: kindsOf(lot.worktree),
			}).toEqual({
				line: expect.stringContaining(`${UNVERIFIED_ACCEPT}${WHY.caseChanged}`),
				receipts: expect.not.arrayContaining(['accepted']),
			})
		},
		boundOf(3),
	)
})

/**
 * A lot whose double case was proven red then green, then edited at review: a revision is what lets it pass. The base
 * holds the buggy code, so the green's code is new to the lot: a green at the base's own code would read as a rollback.
 */
async function editedAfterProofLot(): Promise<RebuiltLot> {
	const lot = await rebuiltLot({
		committed: { [FILE]: BASE_TEST, [PRODUCTION]: BUGGY },
		source: { canned: true },
		rebuilt: { [FILE]: DOUBLE_TEST, [PRODUCTION]: STUB },
		from: false,
	})
	await tddIn({ cwd: lot.worktree, argv: ['red'] })
	writeFiles({ root: lot.worktree, files: { [PRODUCTION]: DONE } })
	await tddIn({ cwd: lot.worktree, argv: ['green'] })
	writeFiles({ root: lot.worktree, files: { [FILE]: testOf([SUM_CALL, EDITED_DOUBLE_CALL]) } })
	return lot
}

/** `lot station <lot> start|end test-writer` from the lot's worktree at `now`. */
function testWriter(params: { lot: RebuiltLot; verb: 'start' | 'end'; now: Date }): void {
	runLot({
		cwd: params.lot.worktree,
		argv: ['station', basename(params.lot.lotFolder), params.verb, 'test-writer'],
		now: params.now,
	})
}

describe('a revision through the verb (the positive control)', () => {
	it(
		'lot revised while a test-writer station runs → its store line; tdd red records it revised with no unverified line, green passes, the gate is ok',
		async () => {
			const lot = await editedAfterProofLot()
			testWriter({ lot, verb: 'start', now: new Date('2026-11-24T11:00:00.000Z') })
			await lotCommand({
				cwd: lot.worktree,
				argv: ['revised', DOUBLE, REASON],
				now: new Date('2026-11-24T11:10:00.000Z'),
			})

			const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })
			const green = await tddIn({ cwd: lot.worktree, argv: ['green'] })
			const gate = await runGate({ cwd: lot.worktree, argv: [] })

			expect({
				store: storeLinesOf({ lotFolder: lot.lotFolder, file: REVISIONS_FILE }).map(
					(line) => line.entry,
				),
				receipts: kindsOf(lot.worktree),
				unverified: `${red.output}${green.output}${gate.output}`.includes(UNVERIFIED_REVISION),
				green: green.exitCode,
				gate: tddStepOf(gate.output),
			}).toEqual({
				store: [DOUBLE],
				receipts: expect.arrayContaining(['revised']),
				unverified: false,
				green: 0,
				gate: 'ok    tdd  2 case(s) of the change: 1 red then green, 1 revised',
			})
		},
		boundOf(6),
	)
})

describe('a revised entry without its test station', () => {
	it(
		'hand-written (no store line) → tdd red, status, green, the gate and the hook show it with its why; no revised receipt',
		async () => {
			const lot = await editedAfterProofLot()
			declare({ root: lot.worktree, entries: { revised: [{ case: DOUBLE, reason: REASON }] } })
			const shown = `${UNVERIFIED_REVISION}${WHY.noRevisionLine}`

			const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })
			const status = await tddIn({ cwd: lot.worktree, argv: ['status'] })
			const green = await tddIn({ cwd: lot.worktree, argv: ['green'] })
			const gate = await runGate({ cwd: lot.worktree, argv: [] })
			git({ root: lot.worktree, args: ['add', '-A'] })
			const hook = await runHookIn({ cwd: lot.worktree })

			expect({
				red: lineOf(red.output),
				status: lineOf(status.output),
				green: lineOf(green.output),
				receipts: kindsOf(lot.worktree),
				gate: tddStepOf(gate.output),
				gateCase: lineOf(gate.output),
				hook: tddStepOf(hook.output),
				hookCase: lineOf(hook.output),
			}).toEqual({
				red: expect.stringContaining(shown),
				status: expect.stringContaining(shown),
				green: expect.stringContaining(shown),
				receipts: expect.not.arrayContaining(['revised']),
				gate: expect.stringMatching(/^FAIL +tdd /),
				gateCase: expect.stringContaining(shown),
				hook: expect.stringMatching(/^FAIL +tdd /),
				hookCase: expect.stringContaining(shown),
			})
		},
		boundOf(7),
	)

	it(
		'a store line naming a test-writer start the events do not hold → tdd red shows it with its why, no revised receipt',
		async () => {
			const lot = await editedAfterProofLot()
			declare({ root: lot.worktree, entries: { revised: [{ case: DOUBLE, reason: REASON }] } })
			const start = TDD_NOW.toISOString()
			appendRevisionLine({ lotFolder: lot.lotFolder, at: start, start })

			const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })

			expect({
				line: lineOf(red.output),
				receipts: kindsOf(lot.worktree),
			}).toEqual({
				line: expect.stringContaining(`${UNVERIFIED_REVISION}${WHY.startNotInEvents(start)}`),
				receipts: expect.not.arrayContaining(['revised']),
			})
		},
		boundOf(3),
	)

	it(
		"a store line naming a real test-writer start, its time after that run's end → tdd red shows it with its why, no revised receipt",
		async () => {
			const lot = await editedAfterProofLot()
			const start = new Date('2026-11-24T11:00:00.000Z')
			const end = new Date('2026-11-24T11:30:00.000Z')
			const at = '2026-11-24T12:00:00.000Z'
			testWriter({ lot, verb: 'start', now: start })
			testWriter({ lot, verb: 'end', now: end })
			declare({ root: lot.worktree, entries: { revised: [{ case: DOUBLE, reason: REASON }] } })
			appendRevisionLine({ lotFolder: lot.lotFolder, at, start: start.toISOString() })

			const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })

			expect({
				line: lineOf(red.output),
				receipts: kindsOf(lot.worktree),
			}).toEqual({
				line: expect.stringContaining(
					`${UNVERIFIED_REVISION}${WHY.afterEnd({ start: start.toISOString(), end: end.toISOString(), at })}`,
				),
				receipts: expect.not.arrayContaining(['revised']),
			})
		},
		boundOf(3),
	)
})

describe('a package that reaches no lot store', () => {
	it(
		'an accept entry → tdd red shows it with its why and counts none; the gate fails naming the case',
		async () => {
			const root = createVitestPackage({
				dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
				files: { [PRODUCTION]: DONE, [FILE]: BASE_TEST },
			})
			writeFiles({ root, files: { [FILE]: DOUBLE_TEST } })
			declare({ root, entries: { accept: [{ case: DOUBLE, reason: REASON }] } })
			const shown = `${UNVERIFIED_ACCEPT}${WHY.noLotStore}`

			const red = await tddIn({ cwd: root, argv: ['red'] })
			const gate = await runGate({ cwd: root, argv: ['--declare', 'src/'] })

			expect({
				line: lineOf(red.output),
				receipts: kindsOf(root),
				gate: tddStepOf(gate.output),
				gateCase: lineOf(gate.output),
			}).toEqual({
				line: expect.stringContaining(shown),
				receipts: expect.not.arrayContaining(['accepted']),
				gate: expect.stringMatching(/^FAIL +tdd /),
				gateCase: expect.stringContaining(shown),
			})
		},
		boundOf(2),
	)
})

/** The text as a regular expression matching it literally. */
function escaped(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
