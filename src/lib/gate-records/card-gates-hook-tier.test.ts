/**
 * The card of a lot's tree reads the hook as the hook tier at the base branch tip (`readGateSource`): a declared hook
 * list proves no full suite, a scoped step of the tip's list gives the card a base, and a hand-over's hook records fold
 * that base. The main checkout, in no lot, keeps its own manifest's tier.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { HOOK_GATE_COMMAND } from '../../../test/gate-hook.constants.ts'
import { runHookIn } from '../../../test/gate-hook.ts'
import { gitPathOf } from '../../../test/gate-records.ts'
import {
	MAIN_PRE_COMMIT,
	PRE_COMMIT_NAME,
	HOOK_RECORD_STEPS,
	HOOK_TIME,
	OWN_GATE_TIME,
} from '../../../test/hook-tree.constants.ts'
import { rewritePackageIn, scopeGuardLotOf, stageIn } from '../../../test/scope-guard-lot.ts'
import { createScopedStep } from '../../../test/scoped-gate-package.ts'
import { FULL_RECORD_FILE } from '../../../test/scratch-checks.constants.ts'
import {
	countingStep,
	createCounter,
	headOf,
	readFolder,
	writeHandoverFolder,
} from '../../../test/scratch-checks.ts'
import { git, writeFiles } from '../../../test/scratch-repository.ts'
import { treeOfWorkingFiles } from '../../../test/scratch-tree.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { resolveHandoverGateScope } from '../handover/handover-gate-scope.ts'
import { TDD_STEP } from '../tdd/tdd.constants.ts'
import { buildCardGateLines } from './card-gates.ts'
import { foldHookBase, hashHookCommand, readIndexTree, readTreeKey } from './check-key.ts'
import { storeCheckRecord } from './check-store.ts'
import { GATE_LINE_NAME, HOOK_RECORD_MODE } from './gate-records.constants.ts'
import { hashStateTree } from './state-hash.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ScopeGuardLot } from '../../../test/scope-guard-lot.types.ts'
import type { GateStep } from '../gate/gate-config.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { CardGateLine, GateRecord } from './gate-records.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const TESTS_STEP_NAME = 'tests'
const PLAIN_STEP_NAME = 'plain'
/** A step of the worktree's own `gate --full` record that counts tests and that no hook step is named after. */
const SUITE_STEP_NAME = 'suite'
const HOOK_SCRIPT_FILE = join('.git', 'hooks', PRE_COMMIT_NAME)
type GateLists = NonNullable<NonNullable<PackageJson['dialecte']>['gate']>

/** Main's package moved to the gate `gate` after the lot's cut. */
function moveMainGate(params: { lot: ScopeGuardLot; gate: GateLists }): void {
	rewritePackageIn({
		root: params.lot.root,
		change: (manifest) => ({
			...manifest,
			dialecte: { ...manifest.dialecte, gate: params.gate },
		}),
		message: 'chore: main moves its gate',
	})
}

/** A hook step of `main`'s list counting tests, on its own counter. */
function testsStep(): GateStep {
	return countingStep({ counter: createCounter(), name: TESTS_STEP_NAME })
}

/** The card's line of the step `name`. */
function lineOf(params: { lines: CardGateLine[]; name: string }): CardGateLine | undefined {
	return params.lines.find((line) => line.name === params.name)
}

/**
 * The card of the tree of `root`'s HEAD, a commit hook's record of it standing beside a full gate record of the commit
 * before (its test step named `SUITE_STEP_NAME`): whether the card keeps the full record's test step, which a hook
 * proving the full suite would answer.
 */
function keepsFullTestStep(params: { root: string }): boolean {
	const { root } = params
	const tree = git({ root, args: ['rev-parse', 'HEAD^{tree}'] }).trim()
	const before = git({ root, args: ['rev-parse', 'HEAD~1^{tree}'] }).trim()
	const full: GateRecord = {
		mode: 'full',
		at: OWN_GATE_TIME,
		head: headOf(root),
		stateHash: hashStateTree(before),
		steps: [
			{
				name: SUITE_STEP_NAME,
				status: 'passed',
				counts: { tests: { passed: 9, failed: 0, skipped: 0, total: 9 } },
			},
		],
	}
	writeFileSync(gitPathOf({ root, name: FULL_RECORD_FILE }), `${JSON.stringify(full, null, 2)}\n`)
	storeCheckRecord({
		root,
		record: {
			mode: HOOK_RECORD_MODE,
			at: HOOK_TIME,
			head: headOf(root),
			stateHash: hashStateTree(tree),
			steps: HOOK_RECORD_STEPS,
			key: { tree, ...readTreeKey({ root, tree }), commandHash: hashHookCommand(root) },
		},
	})
	const lines = buildCardGateLines({ root, tree })
	return lineOf({ lines, name: SUITE_STEP_NAME }) !== undefined
}

/** A lot whose own lists hold no scoped step. */
function plainLot(): ScopeGuardLot {
	const plain = countingStep({ counter: createCounter(), name: PLAIN_STEP_NAME })
	return scopeGuardLotOf({
		dialecte: { gate: { fast: [plain], full: [plain], release: [plain], hook: [plain] } },
	})
}

describe(
	'buildCardGateLines: the hook tier of a lot',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it("a lot whose own package manifest drops main's hook list -> the card reads the hook as main's tier, a declared list proving no full suite, and the main checkout's card reads as before", () => {
			const lot = scopeGuardLotOf()
			const hook = [testsStep()]
			moveMainGate({ lot, gate: { full: hook, hook } })
			writeFileSync(join(lot.root, HOOK_SCRIPT_FILE), `#!/bin/sh\n${MAIN_PRE_COMMIT}\n`, {
				mode: 0o755,
			})

			const keeps = {
				lot: keepsFullTestStep({ root: lot.worktree }),
				main: keepsFullTestStep({ root: lot.root }),
			}

			expect(keeps).toEqual({ lot: true, main: true })
		})

		it("main's hook list holds a scoped step and the lot's lists hold none -> the card resolves a base, and the hook record reads current", async () => {
			const lot = plainLot()
			const scoped = createScopedStep()
			moveMainGate({ lot, gate: { full: [scoped.step], hook: [scoped.step] } })
			stageIn({
				root: lot.worktree,
				files: { 'src/in/a.ts': 'export const a = 1\n' },
			})
			const tree = readIndexTree({ root: lot.worktree })

			await runHookIn({ cwd: lot.worktree })

			const lines = buildCardGateLines({ root: lot.worktree, tree })
			expect({
				scoped: lineOf({ lines, name: scoped.step.name })?.status,
				neverRun: lines.some((line) => line.name === GATE_LINE_NAME),
			}).toEqual({ scoped: 'passed', neverRun: false })
		})

		it('a hand-over of a lot whose hook is scoped only at the tip -> its hook records fold the base and read current on the card', () => {
			const lot = plainLot()
			const scoped = createScopedStep()
			moveMainGate({ lot, gate: { full: [scoped.step], hook: [scoped.step] } })
			const hookScript = join(lot.root, HOOK_SCRIPT_FILE)
			writeFileSync(hookScript, `#!/bin/sh\n${HOOK_GATE_COMMAND}\n`, {
				mode: 0o755,
			})
			writeFiles({ root: lot.worktree, files: { 'src/in/a.ts': 'export const a = 1\n' } })
			const { out } = writeHandoverFolder({
				root: lot.worktree,
				lots: [{ paths: ['src/in/'], message: 'feat(in): a' }],
				branch: lot.branch,
			})
			const handover = readFolder(out)
			const tree = treeOfWorkingFiles(lot.worktree)
			storeCheckRecord({
				root: lot.worktree,
				record: {
					mode: HOOK_RECORD_MODE,
					at: HOOK_TIME,
					head: headOf(lot.worktree),
					stateHash: hashStateTree(tree),
					steps: HOOK_RECORD_STEPS,
					base: { commit: lot.repository.cut, source: 'base-branch' },
					key: {
						tree,
						...readTreeKey({ root: lot.worktree, tree }),
						commandHash: foldHookBase({
							hook: hashHookCommand(lot.worktree),
							gateBase: lot.repository.cut,
						}),
					},
				},
			})

			const scope = resolveHandoverGateScope({ handover })
			const lines = buildCardGateLines({
				root: lot.worktree,
				tree,
				head: handover.lotsFile.head,
			})

			expect({
				folds: 'scoped' in scope && scope.scoped,
				current: lines.filter((line) => line.name !== TDD_STEP.name).map((line) => line.name),
			}).toEqual({
				folds: true,
				current: HOOK_RECORD_STEPS.map((step) => step.name),
			})
		})
	},
)
