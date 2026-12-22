/**
 * `gate --hook` in a lot runs the hook tier at the base branch tip (`readGateSource`): the tip's hook list, else its
 * full list, over the lot's own manifest. A lot with no base branch, or whose tip holds no manifest, runs its own steps
 * and one line after the guards names the fallback. The hook's record is keyed with the hash of the tier it ran, so
 * the card of the lot's tree reads it current.
 */
import { hookRecordsOf, runHookIn, stripStepHashes } from '../../test/gate-hook.ts'
import { rewritePackageIn, scopeGuardLotOf, stageIn } from '../../test/scope-guard-lot.ts'
import { createScopedStep } from '../../test/scoped-gate-package.ts'
import { countRuns, countingStep, createCounter, runGateIn } from '../../test/scratch-checks.ts'
import { git } from '../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readGateSource } from '../lib/ci/local-check-steps.ts'
import { readFullGateRecords } from '../lib/contrib/gate-step-reuse.ts'
import { buildCardGateLines } from '../lib/gate-records/card-gates.ts'
import { hashHookGateCommand, readIndexTree } from '../lib/gate-records/check-key.ts'
import { GATE_LINE_NAME } from '../lib/gate-records/gate-records.constants.ts'
import { findBaseBranchRef, resolveConfiguredBase } from '../lib/gate/gate-base.ts'
import {
	GATE_HOOK_TIER_FALLBACK_LINE,
	GATE_TIER_INVALID,
} from '../lib/gate/gate-config.constants.ts'
import { COMMIT_SET_STEP } from '../lib/gate/hook-declared-commit.constants.ts'
import { DESIGN_STEP } from '../lib/gate/hook-design.constants.ts'
import { SCOPE_STEP } from '../lib/gate/hook-scope.constants.ts'
import { readPackageJson } from '../lib/package-json.ts'
import { TDD_STEP } from '../lib/tdd/tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ScopeGuardLot } from '../../test/scope-guard-lot.types.ts'
import type { HookFallback } from '../lib/ci/local-check-steps.types.ts'
import type { GateStep } from '../lib/gate/gate-config.types.ts'
import type { PackageJson } from '../lib/package-json.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const MISSING_STEP = 'dropped-step'
const KEPT_STEP = 'kept-step'
const MAIN_STEP = 'main-step'
const LOT_STEP = 'lot-step'
const TESTS_STEP = 'tests'
const STEP_LINE = /^(?:ok|FAIL|skip) +(\S+)/
const GUARD_NAMES: string[] = [SCOPE_STEP.name, DESIGN_STEP.name, COMMIT_SET_STEP.name]
type GateLists = NonNullable<NonNullable<PackageJson['dialecte']>['gate']>

/** A step counting its runs on its own counter. */
function stepOf(name: string): { step: GateStep; counter: string } {
	const counter = createCounter()
	return { step: countingStep({ counter, name }), counter }
}

/** A rewrite giving the manifest the gate `gate`. */
function withGate(gate: GateLists): (manifest: PackageJson) => PackageJson {
	return function change(manifest) {
		return {
			...manifest,
			dialecte: {
				...manifest.dialecte,
				gate,
			},
		}
	}
}

/** Main's package moved to the gate `gate` after the lot's cut. */
function moveMainGate(params: { lot: ScopeGuardLot; gate: GateLists }): void {
	rewritePackageIn({
		root: params.lot.root,
		change: withGate(params.gate),
		message: 'chore: main moves its gate',
	})
}

/** A commit staged in the lot's worktree, inside its scope. */
function stageCommit(lot: ScopeGuardLot): void {
	stageIn({ root: lot.worktree, files: { 'src/in/a.ts': 'export const a = 1\n' } })
}

/** The lines of a hook run in the lot's worktree. */
async function hookLinesIn(lot: ScopeGuardLot): Promise<string[]> {
	const result = await runHookIn({ cwd: lot.worktree })
	return result.output.split('\n')
}

/** The names of the steps the lines show, in order. */
function stepNamesOf(lines: string[]): string[] {
	return lines.flatMap((line) => STEP_LINE.exec(line)?.slice(1, 2) ?? [])
}

/** The positions of the step lines of `lines` whose step name `keep` accepts. */
function positionsOf(params: { lines: string[]; keep: (name: string) => boolean }): number[] {
	return params.lines.flatMap((line, position) => {
		const name = STEP_LINE.exec(line)?.[1]
		return name !== undefined && params.keep(name) ? [position] : []
	})
}

/** The fallback line of `kind` printed once, after the guard lines and before the step lines. */
function expectFallbackAfterGuards(params: { lines: string[]; kind: HookFallback }): void {
	const { lines } = params
	const fallback = GATE_HOOK_TIER_FALLBACK_LINE.replace('{kind}', () => params.kind)
	const guards = positionsOf({ lines, keep: (name) => GUARD_NAMES.includes(name) })
	const steps = positionsOf({ lines, keep: (name) => !GUARD_NAMES.includes(name) })
	expect(guards).toHaveLength(GUARD_NAMES.length)
	expect(steps.length).toBeGreaterThan(0)
	const index = lines.indexOf(fallback)
	expect(lines.filter((line) => line === fallback)).toHaveLength(1)
	expect(index).toBeGreaterThan(Math.max(...guards))
	expect(index).toBeLessThan(Math.min(...steps))
}

describe(
	'gate --hook in a lot: the hook tier at the base branch tip',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it("a commit in a lot whose own hook list drops a step main's holds -> that step runs", async () => {
			const kept = stepOf(KEPT_STEP)
			const missing = stepOf(MISSING_STEP)
			const lot = scopeGuardLotOf({ dialecte: { gate: { full: [kept.step], hook: [kept.step] } } })
			moveMainGate({ lot, gate: { full: [kept.step], hook: [kept.step, missing.step] } })
			stageCommit(lot)

			await hookLinesIn(lot)

			expect([countRuns(kept.counter), countRuns(missing.counter)]).toEqual([1, 1])
		})

		it("a lot cut from a base before the hook tier -> its commit runs main's tier, the tdd step first", async () => {
			const main = stepOf(MAIN_STEP)
			const lot = scopeGuardLotOf()
			moveMainGate({ lot, gate: { full: [main.step], hook: [main.step] } })
			stageCommit(lot)

			const lines = await hookLinesIn(lot)

			const names = stepNamesOf(lines).filter((name) => !GUARD_NAMES.includes(name))
			expect({ names: names.slice(0, 2), mainRuns: countRuns(main.counter) }).toEqual({
				names: [TDD_STEP.name, MAIN_STEP],
				mainRuns: 1,
			})
		})

		it('a lot with no base branch -> its own steps run, and one line after the guards names the fallback', async () => {
			const own = stepOf(LOT_STEP)
			const lot = scopeGuardLotOf({ dialecte: { gate: { full: [own.step], hook: [own.step] } } })
			git({ root: lot.root, args: ['branch', '-q', '-m', 'main', 'mainline'] })
			git({ root: lot.root, args: ['remote', 'remove', 'origin'] })
			stageCommit(lot)

			const lines = await hookLinesIn(lot)

			expectFallbackAfterGuards({ lines, kind: 'no-base-branch' })
			expect(countRuns(own.counter)).toBe(1)
		})

		it('a lot whose base tip holds no manifest -> its own steps run, and one line names the fallback', async () => {
			const own = stepOf(LOT_STEP)
			const lot = scopeGuardLotOf({ dialecte: { gate: { full: [own.step], hook: [own.step] } } })
			rewritePackageIn({
				root: lot.root,
				change: () => undefined,
				message: 'chore: main drops its manifest',
			})
			stageCommit(lot)

			const lines = await hookLinesIn(lot)

			expectFallbackAfterGuards({ lines, kind: 'no-package-json' })
			expect(countRuns(own.counter)).toBe(1)
		})

		it("the hook record of a lot's commit -> keyed with the hash of the tier it ran", async () => {
			const own = stepOf(LOT_STEP)
			const main = stepOf(MAIN_STEP)
			const lot = scopeGuardLotOf({ dialecte: { gate: { full: [own.step], hook: [own.step] } } })
			moveMainGate({ lot, gate: { full: [main.step], hook: [main.step] } })
			stageCommit(lot)
			const tree = readIndexTree({ root: lot.worktree })
			const tier = readGateSource({ root: lot.worktree })
			const ownList = { packageJson: tier.packageJson, checkJob: tier.checkJob }

			await runHookIn({ cwd: lot.worktree })

			const [record] = hookRecordsOf({ root: lot.worktree, tree })
			expect(record?.key?.commandHash).toBe(hashHookGateCommand({ source: tier }))
			expect(record?.key?.commandHash).not.toBe(hashHookGateCommand({ source: ownList }))
		})

		it("the card for a lot's tree, read from the main checkout -> the hook record made in its worktree reads current", async () => {
			const own = stepOf(LOT_STEP)
			const main = stepOf(MAIN_STEP)
			const lot = scopeGuardLotOf({ dialecte: { gate: { full: [own.step], hook: [own.step] } } })
			moveMainGate({ lot, gate: { full: [main.step], hook: [main.step] } })
			stageCommit(lot)
			const tree = readIndexTree({ root: lot.worktree })

			await runHookIn({ cwd: lot.worktree })

			const lines = buildCardGateLines({ root: lot.worktree, tree })

			expect({
				main: lines.find((line) => line.name === MAIN_STEP)?.status,
				neverRun: lines.some((line) => line.name === GATE_LINE_NAME),
			}).toEqual({ main: 'passed', neverRun: false })
		})

		it("a lot whose full list differs from the tip's, holding an older cli's full record of its tree -> its hook steps are answered from that record", async () => {
			const own = stepOf(TESTS_STEP)
			const main = stepOf(TESTS_STEP)
			const lot = scopeGuardLotOf({ dialecte: { gate: { full: [own.step], hook: [own.step] } } })
			moveMainGate({ lot, gate: { full: [main.step], hook: [main.step] } })
			stageCommit(lot)
			const tree = readIndexTree({ root: lot.worktree })
			const full = await runGateIn({ cwd: lot.worktree, argv: ['--full'] })
			expect(full.exitCode).toBe(0)
			stripStepHashes({ root: lot.worktree, tree })

			const lines = await hookLinesIn(lot)

			expect({ lotRuns: countRuns(own.counter), mainRuns: countRuns(main.counter) }).toEqual({
				lotRuns: 1,
				mainRuns: 0,
			})
			expect(stepNamesOf(lines)).not.toContain(TESTS_STEP)
		})

		it("a tip whose gate the lot's cli refuses -> the commit fails naming the base branch tip", async () => {
			const own = stepOf(LOT_STEP)
			const lot = scopeGuardLotOf({ dialecte: { gate: { full: [own.step], hook: [own.step] } } })
			const refused = { name: MAIN_STEP } as unknown as GateStep
			moveMainGate({ lot, gate: { full: [own.step], hook: [refused] } })
			stageCommit(lot)
			const base = findBaseBranchRef({
				root: lot.worktree,
				packageJson: readPackageJson(lot.worktree),
			})
			if ('refusal' in base) throw new Error(base.refusal)
			const prefix = GATE_TIER_INVALID.slice(0, GATE_TIER_INVALID.indexOf('{problem}')).replace(
				'{ref}',
				() => base.ref,
			)

			const result = await runHookIn({ cwd: lot.worktree })

			expect({
				exitCode: result.exitCode,
				named: result.output.includes(prefix),
				lotRuns: countRuns(own.counter),
			}).toEqual({ exitCode: 1, named: true, lotRuns: 0 })
		})

		it("a tip whose gate the lot's cli refuses -> the lot's configured base still resolves from its own steps, with no throw", () => {
			const own = { ...stepOf(LOT_STEP).step, scoped: true }
			const lot = scopeGuardLotOf({ dialecte: { gate: { full: [own], hook: [own] } } })
			const refused = { name: MAIN_STEP } as unknown as GateStep
			moveMainGate({ lot, gate: { full: [stepOf(MAIN_STEP).step], hook: [refused] } })
			const ref = findBaseBranchRef({
				root: lot.worktree,
				packageJson: readPackageJson(lot.worktree),
			})
			if ('refusal' in ref) throw new Error(ref.refusal)

			let base: ReturnType<typeof resolveConfiguredBase>
			expect(() => {
				base = resolveConfiguredBase({
					root: lot.worktree,
					packageJson: readPackageJson(lot.worktree),
				})
			}).not.toThrow()

			expect(base).toEqual({
				commit: git({ root: lot.worktree, args: ['merge-base', 'HEAD', ref.ref] }).trim(),
				source: 'base-branch',
			})
		})

		it("a tip whose gate the lot's cli refuses -> contrib's gate-record lookup still reads the lot's full records, with no throw", async () => {
			const own = { ...createScopedStep({ name: LOT_STEP }).step }
			const lot = scopeGuardLotOf({ dialecte: { gate: { full: [own], hook: [own] } } })
			const full = await runGateIn({ cwd: lot.worktree, argv: ['--full'] })
			expect(full.exitCode).toBe(0)
			const refused = { name: MAIN_STEP } as unknown as GateStep
			moveMainGate({ lot, gate: { full: [stepOf(MAIN_STEP).step], hook: [refused] } })
			const packageJson = readPackageJson(lot.worktree)

			let records: ReturnType<typeof readFullGateRecords> | undefined
			expect(() => {
				records = readFullGateRecords({
					root: lot.worktree,
					packageJson,
					base: resolveConfiguredBase({ root: lot.worktree, packageJson }),
				})
			}).not.toThrow()

			expect(
				records?.sources.map((source) => ({
					steps: source.steps.map((step) => step.name),
					answers: source.records.some((record) =>
						record.steps.some((step) => step.name === LOT_STEP && step.status === 'passed'),
					),
					scopedAnswers: source.scopedAnswers,
				})),
			).toEqual([
				{ steps: [LOT_STEP], answers: true, scopedAnswers: false },
				{ steps: [LOT_STEP], answers: false, scopedAnswers: true },
			])
		})
	},
)
