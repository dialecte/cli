/**
 * The hook tier `readGateSource` reads for a lot: the base branch tip's `dialecte.gate` (its hook list, else its
 * full list) over the lot's own manifest, run with the lot's own scripts; the lot's own tier when it has no base
 * branch or the tip holds no manifest, the fallback as data.
 */
import { rewritePackageIn, scopeGuardLotOf } from '../../../test/scope-guard-lot.ts'
import { git } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { DEFAULT_GATE_STEPS } from '../gate/gate-config.constants.ts'
import { resolveGateSteps, resolveHookSteps } from '../gate/gate-config.ts'
import { readGateSource } from './local-check-steps.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ScopeGuardLot } from '../../../test/scope-guard-lot.types.ts'
import type { GateStep } from '../gate/gate-config.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { GateSource } from './local-check-steps.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const LOT_HOOK = [{ name: 'lot-hook', run: 'true' }]
const MAIN_HOOK = [{ name: 'main-hook', run: 'true' }]
const LOT_FAST_STEP = { name: 'lot-fast', run: 'true' }
const TIP_HOOK = [
	{ name: 'tip-hook', run: 'true' },
	{ name: 'tip-hook-two', run: 'true' },
]
const CHECK_STEP = { name: 'check', run: 'true', counts: 'tests' } as const
const LOT_ONLY_STEP = { name: 'lot-only', run: 'npm run lot-only' }
const TIP_FULL_STEP = { name: 'tip-full', run: 'true' }
const NPM_RUN_PREFIX = 'npm run '
const DEFAULT_SKILLS_STEP = defaultFullStepNamed('skills')
const SKIPPED_STEP = DEFAULT_SKILLS_STEP.name
const SKILLS_SCRIPT = DEFAULT_SKILLS_STEP.run.replace(NPM_RUN_PREFIX, '')
const KEPT_SKIP_STEP = defaultFullStepNamed('build').name
const SKIP_REASON = 'no skills in this repository'
const MISSING_BRANCH = 'no-such-base-branch'

/** The step of the default full list named `name`; throws when there is none. */
function defaultFullStepNamed(name: string): GateStep {
	const step = DEFAULT_GATE_STEPS.full.find((candidate) => candidate.name === name)
	if (step === undefined) throw new Error(`the default full list holds no step ${name}`)
	return step
}

/** The fields the step adds to the source, read through a narrow cast: `hookFallback` is the reason for the lot's own tier. */
type TierSource = GateSource & { hookPackageJson?: unknown; hookFallback?: string }

/** A rewrite giving the manifest the gate `gate` (the shared fields kept), and `scripts` when given. */
function withGate(params: {
	gate: Record<string, unknown>
	scripts?: Record<string, string>
}): (manifest: PackageJson) => PackageJson {
	return function change(manifest) {
		return {
			...manifest,
			...(params.scripts !== undefined && { scripts: params.scripts }),
			dialecte: {
				...manifest.dialecte,
				gate: params.gate as NonNullable<PackageJson['dialecte']>['gate'],
			},
		}
	}
}

/** A lot whose own gate has the hook list `LOT_HOOK`, cut before main moves its gate to `tipGate` (main's package). */
function lotWithTip(params: {
	tipGate: Record<string, unknown>
	tipScripts?: Record<string, string>
	lotGate?: Record<string, unknown>
}): ScopeGuardLot {
	const lot = scopeGuardLotOf({
		dialecte: { gate: params.lotGate ?? { full: [CHECK_STEP], hook: LOT_HOOK } },
	})
	rewritePackageIn({
		root: lot.root,
		change: withGate({ gate: params.tipGate, scripts: params.tipScripts }),
		message: 'chore: main moves its gate',
	})
	return lot
}

/** The tier fields of the source read at `root`. */
function tierOf(params: { root: string; tree?: string }): TierSource {
	return readGateSource(params) as TierSource
}

/** The names of the hook steps `source` resolves. */
function hookNamesOf(source: GateSource): string[] {
	return resolveHookSteps({ source }).map((step) => step.name)
}

/** The names of `steps`. */
function namesOf(steps: GateStep[]): string[] {
	return steps.map((step) => step.name)
}

/** The resolved hook step named `name`. */
function hookStepOf(params: { source: GateSource; name: string }): GateStep | undefined {
	return resolveHookSteps({ source: params.source }).find((step) => step.name === params.name)
}

describe(
	'readGateSource: the hook tier of a lot is the base branch tip',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it("a lot whose own hook list differs from the base branch tip's -> the hook steps are the tip's list, and the main checkout of the same repository keeps its own with no fallback", () => {
			const lot = lotWithTip({ tipGate: { full: [CHECK_STEP], hook: TIP_HOOK } })

			// the main checkout leaves main and holds a hook list of its own: the tip stays main
			git({ root: lot.root, args: ['checkout', '-q', '-b', 'local-work'] })
			rewritePackageIn({
				root: lot.root,
				change: withGate({ gate: { full: [CHECK_STEP], hook: MAIN_HOOK } }),
				message: 'feat: local work',
			})

			const inLot = tierOf({ root: lot.worktree })
			const onMain = tierOf({ root: lot.root })

			expect({
				lot: hookNamesOf(inLot),
				lotFallback: inLot.hookFallback,
				main: hookNamesOf(onMain),
				mainFallback: onMain.hookFallback,
			}).toEqual({
				lot: TIP_HOOK.map((step) => step.name),
				lotFallback: undefined,
				main: MAIN_HOOK.map((step) => step.name),
				mainFallback: undefined,
			})
		})

		it("a lot whose tip declares no hook list while its worktree does -> the hook steps are the tip's full list", () => {
			const lot = lotWithTip({ tipGate: { full: [CHECK_STEP, TIP_FULL_STEP] } })

			expect(hookNamesOf(tierOf({ root: lot.worktree }))).toEqual([
				CHECK_STEP.name,
				TIP_FULL_STEP.name,
			])
		})

		it("a tip step, or a default step the tip skips, running an npm script only the lot has -> wired, and run by the lot's script", () => {
			const stepLot = lotWithTip({ tipGate: { full: [CHECK_STEP], hook: [LOT_ONLY_STEP] } })
			rewritePackageIn({
				root: stepLot.worktree,
				change: (manifest) => ({ ...manifest, scripts: { 'lot-only': 'echo lot' } }),
				message: 'feat: the lot script',
			})
			const skipLot = lotWithTip({
				tipGate: { skip: { [SKIPPED_STEP]: SKIP_REASON, [KEPT_SKIP_STEP]: SKIP_REASON } },
				tipScripts: {},
			})
			rewritePackageIn({
				root: skipLot.worktree,
				change: (manifest) => ({ ...manifest, scripts: { [SKILLS_SCRIPT]: 'echo lot' } }),
				message: 'feat: the lot script',
			})

			const tipStep = hookStepOf({
				source: tierOf({ root: stepLot.worktree }),
				name: LOT_ONLY_STEP.name,
			})
			const skipSource = tierOf({ root: skipLot.worktree })
			const skippedStep = hookStepOf({ source: skipSource, name: SKIPPED_STEP })
			const keptStep = hookStepOf({ source: skipSource, name: KEPT_SKIP_STEP })

			expect({ tipStep, skippedStep, keptStep }).toEqual({
				tipStep: { name: LOT_ONLY_STEP.name, run: LOT_ONLY_STEP.run },
				skippedStep: expect.objectContaining({ run: DEFAULT_SKILLS_STEP.run, isDefault: true }),
				keptStep: expect.objectContaining({ isDefault: true, optedOut: SKIP_REASON }),
			})
			expect(skippedStep).not.toHaveProperty('optedOut')
			expect(skippedStep).not.toHaveProperty('unwired')
		})

		it("a lot's tree read at a given tree -> the tip's hook list, the tree's own fast and full lists", () => {
			const lotGate = {
				fast: [LOT_FAST_STEP],
				full: [CHECK_STEP],
				hook: LOT_HOOK,
			}
			const lot = lotWithTip({ tipGate: { full: [TIP_FULL_STEP], hook: TIP_HOOK }, lotGate })
			const tree = git({ root: lot.worktree, args: ['rev-parse', 'HEAD^{tree}'] }).trim()
			// the working files move on after the tree: a read at the tree never sees them
			rewritePackageIn({
				root: lot.worktree,
				change: withGate({ gate: { fast: [LOT_ONLY_STEP], full: [LOT_ONLY_STEP] } }),
				message: 'feat: the lot moves on',
			})

			const source = tierOf({ root: lot.worktree, tree })
			expect({
				hook: hookNamesOf(source),
				fast: namesOf(resolveGateSteps({ source, mode: 'fast' })),
				full: namesOf(resolveGateSteps({ source, mode: 'full' })),
			}).toEqual({
				hook: TIP_HOOK.map((step) => step.name),
				fast: [LOT_FAST_STEP.name],
				full: [CHECK_STEP.name],
			})
		})

		it('a lot with no base branch, or no manifest at the tip -> its own hook steps, the fallback named', () => {
			const noBranch = scopeGuardLotOf({
				dialecte: {
					baseBranch: MISSING_BRANCH,
					gate: { full: [CHECK_STEP], hook: LOT_HOOK },
				},
			})
			const noManifest = lotWithTip({ tipGate: { full: [CHECK_STEP], hook: TIP_HOOK } })
			rewritePackageIn({
				root: noManifest.root,
				change: () => undefined,
				message: 'chore: main drops its manifest',
			})

			const noBranchSource = tierOf({ root: noBranch.worktree })
			const noManifestSource = tierOf({ root: noManifest.worktree })

			expect({
				noBranch: [hookNamesOf(noBranchSource), noBranchSource.hookFallback],
				noManifest: [hookNamesOf(noManifestSource), noManifestSource.hookFallback],
			}).toEqual({
				noBranch: [LOT_HOOK.map((step) => step.name), 'no-base-branch'],
				noManifest: [LOT_HOOK.map((step) => step.name), 'no-package-json'],
			})
		})
	},
)
