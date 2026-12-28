/**
 * The review rounds' writers: `lot choice` never writes a beyond-cap go-ahead;
 * `lot finding` refused past the cap without a go-ahead row, the independent review's rounds allowed up to their bound;
 * `lot snapshot --beyond-cap --by` and a cap-raising `lot risk --effort [--class]` signed by a person from the main
 * checkout only, a lowering unchanged. Every refusal is exit 2 with nothing written. Lot verbs run from the lot's
 * worktree, person-signed ones from the repository's main checkout.
 */
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { landingLotOf } from '../../test/landing-lot.ts'
import { createStationLot } from '../../test/lot-station-workspace.ts'
import { effortLineOf, writeRiskLines } from '../../test/risk-workspace.ts'
import {
	playMoves,
	setIdentityEffort,
	writeLotBrief,
} from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readDecisions } from '../lib/review-rounds/decisions-table.ts'
import { runLot } from './lot.ts'
import { runRecordVerb } from './record.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'
import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { Move } from '../../test/station-records-workspace.types.ts'
import type { RiskLineEffort } from '../factory/json-schema/generated/risk-line.schema.generated.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date(2026, 10, 12, 10, 30, 0)

/** A working store lot of effort medium (cap 2) whose identity names the scratch repository as its worktree. */
function storeLotWith(moves: Move[] = []): StationLot {
	const lot = createStationLot({ repositoryIsWorktree: true })
	setIdentityEffort({ lot, level: 'medium' })
	writeLotBrief({ lot, stepCount: 1 })
	if (moves.length > 0) playMoves({ lot, moves })
	return lot
}

/** The bytes of a file of the lot folder (undefined when it does not exist). */
function fileOf(params: { folder: string; name: string }): string | undefined {
	const path = join(params.folder, params.name)
	return existsSync(path) ? readFileSync(path, 'utf8') : undefined
}

/** `lot choice <folder> --by <by> <decision>` from the lot's worktree. */
function choice(params: { lot: StationLot; by: string; decision: string }) {
	return runRecordVerb({
		verb: 'choice',
		cwd: params.lot.cwd,
		argv: [params.lot.lotFolder, '--by', params.by, params.decision],
		now: NOW,
	})
}

/** `lot finding <folder> --round <round> --severity nit --at a.ts:1 <text>` from the lot's worktree. */
function finding(params: { lot: StationLot; round: number; text: string }) {
	return runRecordVerb({
		verb: 'finding',
		cwd: params.lot.cwd,
		argv: [
			params.lot.lotFolder,
			'--round',
			String(params.round),
			'--severity',
			'nit',
			'--at',
			'a.ts:1',
			params.text,
		],
	})
}

/** The rounds of the findings ledger's rows, in file order (none without a ledger). */
function ledgerRounds(lot: StationLot): number[] {
	const text = fileOf({ folder: lot.lotFolder, name: 'findings-ledger.md' }) ?? ''
	return [...text.matchAll(/^\| R\d+-\d+ \| (\d+) \|/gm)].map((match) => Number(match[1]))
}

describe('lot choice never writes a beyond-cap go-ahead', { timeout: STORE_CASE_TIMEOUT }, () => {
	const FORGED: string[] = [
		'round 3 beyond the cap of 2: one more round',
		'round 3 beyond the cap',
		'round 12 beyond the cap of 2: later',
	]

	for (const decision of FORGED)
		it(`a plain decision written, then "${decision}" -> exit 2, the go-ahead's writer named, decisions.md holds the plain row only`, () => {
			const lot = storeLotWith()

			const plain = choice({ lot, by: 'person-a', decision: 'keep the old flag' })
			const before = fileOf({ folder: lot.lotFolder, name: 'decisions.md' })
			const forged = choice({ lot, by: 'person-a', decision })

			expect(plain.exitCode).toBe(0)
			expect(forged).toEqual({
				exitCode: 2,
				output: expect.stringMatching(
					/^lot choice: a beyond-cap go-ahead is written by lot snapshot \S+ --round (<n>|\d+) --beyond-cap --by <person> --reason <text>$/,
				),
			})
			expect(fileOf({ folder: lot.lotFolder, name: 'decisions.md' })).toBe(before)
			expect(readDecisions(join(lot.lotFolder, 'decisions.md')).map((row) => row.decision)).toEqual(
				['keep the old flag'],
			)
		})

	// the decisions reader trims its cells at both ends (String trim: any white space): the refusal judges the decision as
	// it will be read back
	const BLANKS: { label: string; decision: string }[] = [
		{ label: 'a leading space', decision: ' round 3 beyond the cap of 2: go' },
		{ label: 'a leading tab', decision: '\tround 3 beyond the cap of 2: go' },
		{ label: 'a trailing space and no reason', decision: 'round 3 beyond the cap of 2 ' },
		{ label: 'a leading non-breaking space', decision: '\u00a0round 3 beyond the cap of 2: go' },
	]

	for (const { label, decision } of BLANKS)
		it(`a go-ahead row's shape past the cap of 2 with ${label} -> exit 2, the go-ahead's writer named, nothing written; lot finding one round past the cap still refused`, () => {
			const lot = storeLotWith()

			const forged = choice({ lot, by: 'person-a', decision })
			// the forge's effect: a row read back as round 3's go-ahead lets this finding in; refused, the cap refuses it
			const beyond = finding({ lot, round: 3, text: 'past the cap' })

			expect({
				forged,
				decisions: fileOf({ folder: lot.lotFolder, name: 'decisions.md' }),
				beyond,
				ledger: ledgerRounds(lot),
			}).toEqual({
				forged: {
					exitCode: 2,
					output: expect.toBeOneOf(
						[lot.name, lot.lotFolder].map(
							(named) =>
								`lot choice: a beyond-cap go-ahead is written by lot snapshot ${named} --round <n> --beyond-cap --by <person> --reason <text>`,
						),
					),
				},
				decisions: undefined,
				beyond: {
					exitCode: 2,
					output: expect.toBeOneOf(
						[lot.name, lot.lotFolder].map(
							(named) =>
								`lot finding: round 3 is beyond the cap of 2 (effort medium): a further round needs lot snapshot ${named} --round 3 --beyond-cap --by <person> --reason <text>, from the main checkout`,
						),
					),
				},
				ledger: [],
			})
		})
})

describe('lot finding and the cap', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('effort medium (cap 2), no snapshot: a finding at the cap written, one past it refused (exit 2, the cap line), the ledger holds the first only', () => {
		const lot = storeLotWith()

		const within = finding({ lot, round: 2, text: 'within the cap' })
		const beyond = finding({ lot, round: 3, text: 'past the cap' })

		expect(within.exitCode).toBe(0)
		expect(beyond.exitCode).toBe(2)
		expect(beyond.output).toBeOneOf(
			[lot.name, lot.lotFolder].map(
				(named) =>
					`lot finding: round 3 is beyond the cap of 2 (effort medium): a further round needs lot snapshot ${named} --round 3 --beyond-cap --by <person> --reason <text>, from the main checkout`,
			),
		)
		expect(ledgerRounds(lot)).toEqual([2])
	})

	it('snapshots 1-2, one completed independent review after the last snapshot: the independent round written, the next refused beyond the independent rounds', () => {
		const lot = storeLotWith([
			{ snapshot: 1 },
			{ snapshot: 2 },
			{ station: 'independent-reviewer', verdict: 'fix-then-repass' },
		])

		const independent = finding({ lot, round: 3, text: 'the independent pass' })
		const beyond = finding({ lot, round: 4, text: 'one pass too far' })

		expect({ independent: independent.exitCode, beyond }).toEqual({
			independent: 0,
			beyond: {
				exitCode: 2,
				output:
					"lot finding: round 4 is beyond the independent review's rounds (2 + 1 independent passes)",
			},
		})
		expect(ledgerRounds(lot)).toEqual([3])
	})

	it('snapshots 1-2, one completed and one running independent review: the second independent round written, the next refused (2 + 2 independent passes)', () => {
		const lot = storeLotWith([
			{ snapshot: 1 },
			{ snapshot: 2 },
			{ station: 'independent-reviewer', verdict: 'fix-then-repass' },
			{ open: 'independent-reviewer' },
		])

		const running = finding({ lot, round: 4, text: 'the running pass' })
		const beyond = finding({ lot, round: 5, text: 'one pass too far' })

		expect({ running: running.exitCode, beyond }).toEqual({
			running: 0,
			beyond: {
				exitCode: 2,
				output:
					"lot finding: round 5 is beyond the independent review's rounds (2 + 2 independent passes)",
			},
		})
		expect(ledgerRounds(lot)).toEqual([4])
	})

	it('snapshots 1-2, an independent review ended before the last snapshot only: the round after it refused (exit 2), nothing written', () => {
		const lot = storeLotWith([
			{ snapshot: 1 },
			{ station: 'independent-reviewer', verdict: 'approve' },
			{ snapshot: 2 },
		])

		const beyond = finding({ lot, round: 3, text: 'no pass after round 2' })

		expect(beyond.exitCode).toBe(2)
		expect(beyond.output).toBeOneOf(
			[lot.name, lot.lotFolder].map(
				(named) =>
					`lot finding: round 3 is beyond the cap of 2 (effort medium): a further round needs lot snapshot ${named} --round 3 --beyond-cap --by <person> --reason <text>, from the main checkout`,
			),
		)
		expect(fileOf({ folder: lot.lotFolder, name: 'findings-ledger.md' })).toBeUndefined()
	})
})

/** A landing lot (its own linked worktree beside the main checkout) whose `risk.jsonl` holds a person's effort. */
function landingLotWithEffort(effort: RiskLineEffort): LandingLot {
	const lot = landingLotOf()
	writeRiskLines({ folder: lot.lotFolder, lines: [effortLineOf({ effort })] })
	return lot
}

/** The lot repository's main checkout, real path. */
function mainCheckoutOf(lot: LandingLot): string {
	return realpathSync(lot.workspace.repository)
}

/** `lot <verb> <lot name> <words>` from `cwd`. */
function lotVerb(params: { lot: LandingLot; cwd: string; verb: string; words: string[] }) {
	return runLot({
		cwd: params.cwd,
		argv: [params.verb, params.lot.name, ...params.words],
		now: NOW,
	})
}

/** The names of the lot folder that a beyond-cap snapshot of round 2 writes, present now, and its decisions. */
function goAheadTraces(lot: LandingLot): { names: string[]; decisions: string | undefined } {
	return {
		names: ['round-2', 'round-2.base', 'round-2.deleted', 'round-2.state'].filter((name) =>
			existsSync(join(lot.lotFolder, name)),
		),
		decisions: fileOf({ folder: lot.lotFolder, name: 'decisions.md' }),
	}
}

const GO_AHEAD_REASON = ['--reason', 'one more round']

describe(
	'lot snapshot --beyond-cap --by is a person signing from the main checkout',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('from the lot worktree by person-a -> exit 2, the main checkout named, nothing written; then from the main checkout by person-a -> taken, the row by person-a', () => {
			const lot = landingLotWithEffort('low')
			expect(
				lotVerb({ lot, cwd: lot.worktree, verb: 'snapshot', words: ['--round', '1'] }).exitCode,
			).toBe(0)

			const fromWorktree = lotVerb({
				lot,
				cwd: lot.worktree,
				verb: 'snapshot',
				words: ['--round', '2', '--beyond-cap', '--by', 'person-a', ...GO_AHEAD_REASON],
			})
			const traces = goAheadTraces(lot)
			const fromMain = lotVerb({
				lot,
				cwd: mainCheckoutOf(lot),
				verb: 'snapshot',
				words: ['--round', '2', '--beyond-cap', '--by', 'person-a', ...GO_AHEAD_REASON],
			})

			expect({ fromWorktree, traces }).toEqual({
				fromWorktree: {
					exitCode: 2,
					output: `lot snapshot --by is a person's signature: run it from the main checkout ${mainCheckoutOf(lot)} of the lot's repository`,
				},
				traces: { names: [], decisions: undefined },
			})
			expect(fromMain.exitCode).toBe(0)
			expect(readDecisions(join(lot.lotFolder, 'decisions.md'))).toEqual([
				expect.objectContaining({ by: 'person-a' }),
			])
		})

		for (const by of ['orchestrator', 'lot-session', 'reviewer', 'independent-reviewer'])
			it(`from the main checkout --by ${by} -> exit 2, a person signs here (the line names the main checkout), nothing written`, () => {
				const lot = landingLotWithEffort('low')
				expect(
					lotVerb({ lot, cwd: lot.worktree, verb: 'snapshot', words: ['--round', '1'] }).exitCode,
				).toBe(0)

				const result = lotVerb({
					lot,
					cwd: mainCheckoutOf(lot),
					verb: 'snapshot',
					words: ['--round', '2', '--beyond-cap', '--by', by, ...GO_AHEAD_REASON],
				})

				expect({ result, traces: goAheadTraces(lot) }).toEqual({
					result: {
						exitCode: 2,
						output: `lot snapshot --by ${by}: a person signs here, not an orchestrator, a lot session or a station, from the main checkout ${mainCheckoutOf(lot)}`,
					},
					traces: { names: [], decisions: undefined },
				})
			})
	},
)

describe(
	'lot risk: raising the cap is a person signing from the main checkout',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		type RaiseCase = { title: string; words: string[] }

		const RAISES: RaiseCase[] = [
			{ title: '--effort high (cap 1 -> 3)', words: ['--effort', 'high', '--by', 'person-a'] },
			{
				title: '--effort low --class high (cap 1 -> 3 by the class)',
				words: [
					'--effort',
					'low',
					'--class',
					'high',
					'--by',
					'person-a',
					'--reason',
					'writes the store',
				],
			},
			{ title: '--effort medium (cap 1 -> 2)', words: ['--effort', 'medium', '--by', 'person-a'] },
		]

		for (const { title, words } of RAISES)
			it(`effort low, ${title} from the lot worktree -> exit 2, the main checkout named, risk.jsonl unchanged`, () => {
				const lot = landingLotWithEffort('low')
				const before = fileOf({ folder: lot.lotFolder, name: 'risk.jsonl' })

				const result = lotVerb({ lot, cwd: lot.worktree, verb: 'risk', words })

				expect({ result, risk: fileOf({ folder: lot.lotFolder, name: 'risk.jsonl' }) }).toEqual({
					result: {
						exitCode: 2,
						output: `lot risk --by is a person's signature: run it from the main checkout ${mainCheckoutOf(lot)} of the lot's repository`,
					},
					risk: before,
				})
			})

		it('effort low, --effort high --by orchestrator from the main checkout -> exit 2, a person signs here, risk.jsonl unchanged; --by person-a there -> recorded', () => {
			const lot = landingLotWithEffort('low')
			const before = fileOf({ folder: lot.lotFolder, name: 'risk.jsonl' })

			const byOrchestrator = lotVerb({
				lot,
				cwd: mainCheckoutOf(lot),
				verb: 'risk',
				words: ['--effort', 'high', '--by', 'orchestrator'],
			})
			const unchanged = fileOf({ folder: lot.lotFolder, name: 'risk.jsonl' })
			const byPerson = lotVerb({
				lot,
				cwd: mainCheckoutOf(lot),
				verb: 'risk',
				words: ['--effort', 'high', '--by', 'person-a'],
			})

			expect({ byOrchestrator, unchanged: unchanged === before }).toEqual({
				byOrchestrator: {
					exitCode: 2,
					output: `lot risk --by orchestrator: a person signs here, not an orchestrator, a lot session or a station, from the main checkout ${mainCheckoutOf(lot)}`,
				},
				unchanged: true,
			})
			expect(byPerson).toEqual({
				exitCode: 0,
				output: `lot risk: effort high recorded by person-a - ${join(lot.lotFolder, 'risk.jsonl')}`,
			})
		})

		it('effort low held to class high (cap 3): --effort high from the lot worktree -> recorded (the effort rises, the cap stays); --effort low recorded (cap 1); then --effort medium from the worktree -> exit 2, a raise', () => {
			const lot = landingLotOf()
			writeRiskLines({
				folder: lot.lotFolder,
				lines: [effortLineOf({ effort: 'low', class: 'high' })],
			})

			const keptCap = lotVerb({
				lot,
				cwd: lot.worktree,
				verb: 'risk',
				words: ['--effort', 'high', '--by', 'person-a'],
			})
			const lowered = lotVerb({
				lot,
				cwd: lot.worktree,
				verb: 'risk',
				words: ['--effort', 'low', '--by', 'person-a'],
			})
			const afterLowering = fileOf({ folder: lot.lotFolder, name: 'risk.jsonl' })
			const raised = lotVerb({
				lot,
				cwd: lot.worktree,
				verb: 'risk',
				words: ['--effort', 'medium', '--by', 'person-a'],
			})

			expect({ keptCap, lowered: lowered.exitCode }).toEqual({
				keptCap: {
					exitCode: 0,
					output: `lot risk: effort high recorded by person-a - ${join(lot.lotFolder, 'risk.jsonl')}`,
				},
				lowered: 0,
			})
			expect({ raised, risk: fileOf({ folder: lot.lotFolder, name: 'risk.jsonl' }) }).toEqual({
				raised: {
					exitCode: 2,
					output: `lot risk --by is a person's signature: run it from the main checkout ${mainCheckoutOf(lot)} of the lot's repository`,
				},
				risk: afterLowering,
			})
		})

		it('effort high, --effort low from the lot worktree -> recorded (a lowering is unchanged); raising it back from the worktree -> exit 2, risk.jsonl as after the lowering', () => {
			const lot = landingLotWithEffort('high')

			const lowered = lotVerb({
				lot,
				cwd: lot.worktree,
				verb: 'risk',
				words: ['--effort', 'low', '--by', 'person-a'],
			})
			const afterLowering = fileOf({ folder: lot.lotFolder, name: 'risk.jsonl' })
			const raised = lotVerb({
				lot,
				cwd: lot.worktree,
				verb: 'risk',
				words: ['--effort', 'high', '--by', 'person-a'],
			})

			expect(lowered).toEqual({
				exitCode: 0,
				output: `lot risk: effort low recorded by person-a - ${join(lot.lotFolder, 'risk.jsonl')}`,
			})
			expect({ raised, risk: fileOf({ folder: lot.lotFolder, name: 'risk.jsonl' }) }).toEqual({
				raised: {
					exitCode: 2,
					output: `lot risk --by is a person's signature: run it from the main checkout ${mainCheckoutOf(lot)} of the lot's repository`,
				},
				risk: afterLowering,
			})
		})
	},
)
