/**
 * WLK-G step 3: a whole `tdd green` in a lot's own worktree first runs the package's declared hook list (the parts),
 * before any receipt; a failing part refuses the green with no receipt written. A narrowed green, a worktree of no lot
 * and a package declaring no hook list run no part.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { hookRecordsOf, indexTreeOf, runHookIn } from '../../test/gate-hook.ts'
import { countRuns, countingStep, createCounter } from '../../test/scratch-checks.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { createLotVitestPackage } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readEvents } from '../lib/events/read-events.ts'
import { runGate } from './gate.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { GateStep } from '../lib/gate/gate-config.types.ts'
import type { TddLedger, TddReceipt } from '../lib/tdd/tdd.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-12-22T12:00:00.000Z')
const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const IMPLEMENTED =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const ADD_TEST = [
	"import { add } from './add.ts'",
	"import { expect, it } from 'vitest'",
	"it('one plus two → three', () => { expect(add(1, 2)).toBe(3) })",
	'',
].join('\n')
const BROKEN_PART_LINE = 'the check part found a broken thing'
/** Passes on the stub, so the red is taken; fails once the code is written. */
const BROKEN_PART: GateStep = {
	name: 'check',
	run: `grep -q 'not implemented' src/add.ts || { echo '${BROKEN_PART_LINE}'; exit 1; }`,
}

/** The `tdd-green` step.end events of the lot, as `[exit, narrowed]`. */
function greenEnds(lot: StationLot): Array<[number | undefined, boolean]> {
	return readEvents({ file: lot.eventsFile })
		.events.filter((event) => event.kind === 'step.end' && event.step === 'tdd-green')
		.map((event) => [event.exit, event.narrowed === true])
}

/** A hook part that only appends to the counter file: it prints no test count, so it is no counting (test) step. */
function plainStep(params: { counter: string; name: string }): GateStep {
	return { name: params.name, run: `echo run >> '${params.counter}'` }
}

function tdd(params: { cwd: string; argv: string[] }) {
	return runTdd({ cwd: params.cwd, argv: params.argv, now: () => NOW })
}

/** The receipts of the worktree's tdd ledger, as `<kind> <name>`. */
function receiptLines(root: string): string[] {
	const path = join(root, '.git', 'dialecte-tdd.json')
	if (!existsSync(path)) return []
	const ledger = JSON.parse(readFileSync(path, 'utf8')) as TddLedger
	return ledger.entries
		.filter((entry): entry is TddReceipt => entry.kind !== 'freeze')
		.map((receipt) => `${receipt.kind} ${receipt.name}`)
}

/**
 * A lot's own worktree declaring `hook` as its hook list: the stub committed, the test file new and its red taken,
 * the production implemented after it, so a green has a case to judge.
 */
async function lotAtGreen(params: {
	dialecte?: Record<string, unknown>
	hook?: GateStep[]
	/** Counter files emptied after the red: the case counts the green's runs alone. */
	counters?: string[]
}): Promise<{ root: string; lot: StationLot }> {
	const { root, lot } = createLotVitestPackage({
		files: { 'src/add.ts': STUB },
		...((params.dialecte || params.hook) && {
			dialecte: params.dialecte ?? { gate: { hook: params.hook } },
		}),
	})
	writeFiles({ root, files: { 'src/add.test.ts': ADD_TEST } })
	await tdd({ cwd: root, argv: ['red'] })
	for (const counter of params.counters ?? []) writeFileSync(counter, '')
	writeFileSync(join(root, 'src/add.ts'), IMPLEMENTED)
	return { root, lot }
}

describe(
	'tdd green runs the declared hook list first, in a lot worktree',
	{
		timeout: LOT_TDD_SCENARIO_TIMEOUT,
	},
	() => {
		it('a lot worktree whose hook part fails → the whole green is refused (exit 1), the part’s lines printed, no green receipt written, its step.end exit 1 (a failed claim: unchecked)', async () => {
			const { root, lot } = await lotAtGreen({ hook: [BROKEN_PART] })

			const result = await tdd({ cwd: root, argv: ['green'] })

			expect({
				exitCode: result.exitCode,
				partLines: result.output.includes(BROKEN_PART_LINE),
				receipts: receiptLines(root),
				ends: greenEnds(lot),
			}).toEqual({
				exitCode: 1,
				partLines: true,
				receipts: ['red one plus two → three'],
				ends: [[1, false]],
			})
		})

		it('a lot worktree with a declared hook list and no changed test file → the parts run once, no case is judged, no receipt written, and a passing whole tdd-green step.end is recorded (the claim)', async () => {
			const counter = createCounter()
			const { root, lot } = createLotVitestPackage({
				files: { 'src/add.ts': IMPLEMENTED },
				dialecte: { gate: { hook: [plainStep({ counter, name: 'check' })] } },
			})

			const result = await tdd({ cwd: root, argv: ['green'] })

			expect({
				exitCode: result.exitCode,
				partRuns: countRuns(counter),
				receipts: receiptLines(root),
				ends: greenEnds(lot),
			}).toEqual({ exitCode: 0, partRuns: 1, receipts: [], ends: [[0, false]] })
		})

		it('a whole green whose parts passed and no changed test file → one line says no case was judged', async () => {
			const { root } = createLotVitestPackage({
				files: { 'src/add.ts': IMPLEMENTED },
				dialecte: { gate: { hook: [plainStep({ counter: createCounter(), name: 'check' })] } },
			})

			const result = await tdd({ cwd: root, argv: ['green'] })

			expect(result.output).toContain('the hook parts passed; no test file new or changed')
		})

		it('a lot worktree whose hook list does not validate → the green is refused with the config error, no receipt written', async () => {
			const invalid = { name: 'check', run: 'true', heavy: 'yes' } as unknown as GateStep
			const { root } = await lotAtGreen({ hook: [invalid] })

			const result = await tdd({ cwd: root, argv: ['green'] })

			expect({
				refused: result.exitCode !== 0,
				configError: result.output.includes('dialecte.gate.hook, step "check"'),
				receipts: receiptLines(root),
			}).toEqual({
				refused: true,
				configError: true,
				receipts: [],
			})
		})

		it('the parts pass → a hook-gate record of the working tree (key and step hash) is stored, and a following gate --hook answers from it without running the part again', async () => {
			const counter = createCounter()
			const { root } = await lotAtGreen({
				hook: [plainStep({ counter, name: 'check' })],
				counters: [counter],
			})

			const green = await tdd({ cwd: root, argv: ['green'] })
			git({ root, args: ['add', '-A'] })
			const tree = indexTreeOf({ root })
			const [record] = hookRecordsOf({ root, tree })
			const hook = await runHookIn({ cwd: root })

			expect({
				greenExit: green.exitCode,
				recordKey: {
					tree: record?.key?.tree,
					lockHash: record?.key?.lockHash,
					commandHash: record?.key?.commandHash,
					linked: record?.key?.linked,
				},
				steps: record?.steps.map((step) => [step.name, step.status, step.stepHash]),
				hookExit: hook.exitCode,
				answered: hook.output.includes('reused check from hook-gate'),
				partRuns: countRuns(counter),
			}).toEqual({
				greenExit: 0,
				recordKey: {
					tree,
					lockHash: expect.any(String),
					commandHash: expect.stringMatching(/^[0-9a-f]{64}$/),
					linked: expect.any(String),
				},
				steps: [['check', 'passed', expect.stringMatching(/^[0-9a-f]{64}$/)]],
				hookExit: 0,
				answered: true,
				partRuns: 1,
			})
		})

		it.each([
			{ form: 'test file', argv: ['green', 'src/add.test.ts'] },
			{ form: 'case', argv: ['green', 'src/add.test.ts::one plus two → three'] },
		])('a green narrowed to a $form → no part runs', async ({ argv }) => {
			const counter = createCounter()
			const { root } = await lotAtGreen({
				hook: [plainStep({ counter, name: 'check' })],
				counters: [counter],
			})

			const result = await tdd({ cwd: root, argv })

			expect({ exitCode: result.exitCode, partRuns: countRuns(counter) }).toEqual({
				exitCode: 0,
				partRuns: 0,
			})
		})

		it('a package declaring no dialecte.gate at all → no part runs and no hook-gate record is written', async () => {
			const { root } = await lotAtGreen({})

			const result = await tdd({ cwd: root, argv: ['green'] })
			git({ root, args: ['add', '-A'] })

			expect({
				exitCode: result.exitCode,
				hookRecords: hookRecordsOf({ root, tree: indexTreeOf({ root }) }),
			}).toEqual({ exitCode: 0, hookRecords: [] })
		})

		it('a green narrowed to a test file, then a whole green → the narrowed step.end carries narrowed true, the whole one does not', async () => {
			const { root, lot } = await lotAtGreen({
				hook: [plainStep({ counter: createCounter(), name: 'check' })],
			})

			await tdd({ cwd: root, argv: ['green', 'src/add.test.ts'] })
			await tdd({ cwd: root, argv: ['green'] })

			const ends = readEvents({ file: lot.eventsFile }).events.filter(
				(event) => event.kind === 'step.end' && event.step === 'tdd-green',
			)
			expect(ends.map((event) => event.narrowed === true)).toEqual([true, false])
		})

		it('a lot worktree declaring no hook list (a full list only) → no part runs', async () => {
			const counter = createCounter()
			const { root } = await lotAtGreen({
				dialecte: { gate: { full: [plainStep({ counter, name: 'check' })] } },
			})

			const result = await tdd({ cwd: root, argv: ['green'] })

			expect({ exitCode: result.exitCode, partRuns: countRuns(counter) }).toEqual({
				exitCode: 0,
				partRuns: 0,
			})
		})

		it('a worktree of no lot declaring a hook list → no part runs', async () => {
			const counter = createCounter()
			const root = createVitestPackage({
				files: { 'src/add.ts': STUB },
				dialecte: { gate: { hook: [plainStep({ counter, name: 'check' })] } },
			})
			writeFiles({ root, files: { 'src/add.test.ts': ADD_TEST } })
			await tdd({ cwd: root, argv: ['red'] })
			writeFileSync(join(root, 'src/add.ts'), IMPLEMENTED)

			const result = await tdd({ cwd: root, argv: ['green'] })

			expect({ exitCode: result.exitCode, partRuns: countRuns(counter) }).toEqual({
				exitCode: 0,
				partRuns: 0,
			})
		})

		it('the gate’s own tdd step in a lot, after a green that ran the parts → it reads receipts only: the part does not run again', async () => {
			const counter = createCounter()
			const { root } = await lotAtGreen({
				dialecte: {
					gate: {
						fast: [{ name: 'quick', run: 'true' }],
						hook: [plainStep({ counter, name: 'check' })],
					},
				},
			})
			await tdd({ cwd: root, argv: ['green'] })
			const before = countRuns(counter)

			const gated = await runGate({ cwd: root, argv: ['--fast'] })

			expect({
				gateRan: gated.output.includes('  tdd  '),
				partRunsAdded: countRuns(counter) - before,
			}).toEqual({
				gateRan: true,
				partRunsAdded: 0,
			})
		})

		it('a hook list holding a plain step and a counting step → the plain step runs once, the counting step does not, the green exits 0', async () => {
			const plain = createCounter()
			const counting = createCounter()
			const { root } = await lotAtGreen({
				hook: [
					plainStep({ counter: plain, name: 'check' }),
					countingStep({ counter: counting, name: 'tests' }),
				],
				counters: [plain, counting],
			})

			const result = await tdd({ cwd: root, argv: ['green'] })

			expect({
				exitCode: result.exitCode,
				plainRuns: countRuns(plain),
				countingRuns: countRuns(counting),
			}).toEqual({ exitCode: 0, plainRuns: 1, countingRuns: 0 })
		})
	},
)
