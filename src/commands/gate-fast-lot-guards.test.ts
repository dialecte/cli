/**
 * `gate --fast` measuring a lot from its base, at its edges: a review throwaway (only the tests step is rebased), a
 * `--base` the person gave, a stacked lot, a damaged stack record, and a record of the step made another way.
 */
import { existsSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeStoreLot } from '../../test/brief-workspace.ts'
import {
	CHANGED_RUN,
	NO_TEST_CODE,
	REBASABLE_STEP,
	SCRIPT_STEP,
} from '../../test/gate-fast-lot-helpers.constants.ts'
import {
	callsOf,
	createFastLot,
	lotBaseOf,
	runAsPlainCheckout,
} from '../../test/gate-fast-lot-helpers.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { STEP_LOT } from '../../test/step-events-lot.constants.ts'
import { headStateHashOf } from '../lib/gate-records/state-hash.ts'
import { THROWAWAY_TDD_NOTE } from '../lib/gate/changed-from.constants.ts'
import { STACK_DAMAGE, STACK_FILE, STACK_SCHEMA } from '../lib/store/stack.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runGate } from './gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StepLot } from '../../test/step-events-lot.types.ts'
import type { GateStep } from '../lib/gate/gate-config.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const PARENT_LOT = '0170-repo-parent'
const PARENT_BRANCH = 'feat/p'

/** Commits `files` in the lot's worktree; the new HEAD. */
function commitIn(params: {
	lot: Pick<StepLot, 'worktree'>
	root?: string
	files: Record<string, string>
}): string {
	const root = params.root ?? params.lot.worktree
	writeFiles({ root, files: params.files })
	git({ root, args: ['add', '-A'] })
	git({ root, args: ['commit', '-q', '-m', 'feat: work'] })
	return git({ root, args: ['rev-parse', 'HEAD'] }).trim()
}

/** A lot with its tdd step exempt (the receipts are not this file's subject) and a vitest stand-in in its package. */
function exemptLot(params: { step: GateStep; full?: GateStep[] }) {
	const { lot, state } = createFastLot({ step: params.step, full: params.full })
	writeFiles({
		root: lot.worktree,
		files: {
			'.dialecte/lot.json': `${JSON.stringify({ tdd: 'exempt: a fixture' })}\n`,
		},
	})
	return { lot, state, base: lotBaseOf(lot) }
}

describe('gate --fast in a review throwaway', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('G-9 at the head of a lot with a committed test file → the tests step rebased, the tdd step as today with a note, no part written', async () => {
		const { lot, state, base } = exemptLot({ step: REBASABLE_STEP })
		const head = commitIn({ lot, files: { 'src/a.test.ts': 'export {}\n' } })
		const throwaway = join(lot.worktree, '..', `${STEP_LOT}-round-1`)
		git({
			root: lot.workspace.repository,
			args: ['worktree', 'add', '-q', '-b', 'review/round-1', throwaway, head],
		})

		const result = await runGate({ cwd: throwaway, argv: [] })

		expect(callsOf(state)).toEqual([`${CHANGED_RUN} ${base}`])
		expect(result.output).toContain(NO_TEST_CODE)
		expect(result.output).toContain(THROWAWAY_TDD_NOTE)
		expect(existsSync(join(lot.lotFolder, STORE_FILES.tests))).toBe(false)
	})
})

describe(
	'gate --fast in a lot own worktree, edges',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('G-10 --base <ref> → the tdd step and the tests step both measure from where HEAD left the ref', async () => {
			const { lot, state } = exemptLot({ step: REBASABLE_STEP })
			const middle = commitIn({
				lot,
				files: { 'src/a.ts': 'export const a = 1\n' },
			})
			git({ root: lot.worktree, args: ['branch', 'middle', middle] })
			commitIn({ lot, files: { 'src/b.ts': 'export const b = 1\n' } })

			const result = await runGate({
				cwd: lot.worktree,
				argv: ['--base', 'middle'],
			})

			expect(callsOf(state)).toEqual([`${CHANGED_RUN} ${middle}`])
			expect(result.output).toContain(`tdd base: ${middle.slice(0, 7)}`)
		})

		it('G-11 a stack.json that does not read → the tdd step fails naming it, the list is not run, no part written, the failed run on record', async () => {
			const { lot, state } = exemptLot({ step: REBASABLE_STEP })
			const head = commitIn({ lot, files: { 'src/a.ts': 'export const a = 1\n' } })
			writeFileSync(join(lot.lotFolder, STACK_FILE), '{ torn')

			const result = await runGate({ cwd: lot.worktree, argv: [] })

			expect(result.output).toContain(`tdd base: ${STACK_DAMAGE}`)
			expect(callsOf(state)).toEqual([])
			const file = join(lot.lotFolder, STORE_FILES.tests)
			const record: unknown = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined
			expect(record).toEqual({
				schema: 2,
				runs: [
					{
						package: '',
						stateHash: headStateHashOf({ root: lot.worktree }),
						kind: 'fast',
						state: 'failed',
						step: 'tdd',
						seq: expect.any(Number),
						at: expect.any(String),
						head,
					},
				],
			})
		})

		it('G-12 a lot stacked on an open parent with a commit → the tests step measures from the parent line, not from main', async () => {
			const { lot, state } = exemptLot({ step: REBASABLE_STEP })
			const parentTip = commitIn({
				lot,
				files: { 'src/parent.ts': 'export const p = 1\n' },
			})
			git({ root: lot.worktree, args: ['branch', PARENT_BRANCH, parentTip] })
			commitIn({ lot, files: { 'src/child.ts': 'export const c = 1\n' } })
			writeStoreLot({
				workspace: lot.workspace,
				name: PARENT_LOT,
				scope: ['src/'],
				branch: PARENT_BRANCH,
				repository: lot.workspace.repository,
			})
			writeFileSync(
				join(lot.lotFolder, STACK_FILE),
				`${JSON.stringify({ schema: STACK_SCHEMA, parent: PARENT_LOT })}\n`,
			)

			await runGate({ cwd: lot.worktree, argv: [] })

			expect(callsOf(state)).toEqual([`${CHANGED_RUN} ${parentTip}`])
		})

		it('G-16 a step run as written, a record of the same command made outside a lot (selects changed) → not reused', async () => {
			const { lot, state } = exemptLot({ step: SCRIPT_STEP })
			commitIn({ lot, files: { 'src/a.ts': 'export const a = 1\n' } })
			await runAsPlainCheckout(lot)

			const result = await runGate({ cwd: lot.worktree, argv: [] })

			expect(result.output).not.toContain('reused')
			expect(callsOf(state)).toEqual([CHANGED_RUN, CHANGED_RUN])
		})

		it('G-7 a plain checkout one commit beyond main → as today: vitest called bare, no base line, the second run reused', async () => {
			const { lot, state } = exemptLot({ step: REBASABLE_STEP })
			commitIn({ lot, files: { 'src/a.ts': 'export const a = 1\n' } })
			const plain = join(lot.worktree, '..', 'plain-checkout')
			git({ root: lot.workspace.repository, args: ['worktree', 'move', lot.worktree, plain] })

			const first = await runGate({ cwd: plain, argv: [] })
			const second = await runGate({ cwd: plain, argv: [] })

			expect(callsOf(state)).toEqual([CHANGED_RUN])
			expect(first.output).not.toContain('tdd base:')
			expect(second.output).toContain('reused')
		})

		it('G-8 a lot worktree with no commit of its own (lot base at HEAD) → as today: bare call, no base line, a part written', async () => {
			const { lot, state } = exemptLot({ step: REBASABLE_STEP })

			const result = await runGate({ cwd: lot.worktree, argv: [] })

			expect(callsOf(state)).toEqual([CHANGED_RUN])
			expect(result.output).not.toContain('tdd base:')
			expect(existsSync(join(lot.lotFolder, STORE_FILES.tests))).toBe(true)
		})

		it('G-13 --hook then --full in a lot with commits, a changed-only full list → two bare vitest calls, never the lot base', async () => {
			const { lot, state } = exemptLot({ step: REBASABLE_STEP, full: [REBASABLE_STEP] })
			commitIn({ lot, files: { 'src/a.ts': 'export const a = 1\n' } })

			await runGate({ cwd: lot.worktree, argv: ['--hook'] })
			await runGate({ cwd: lot.worktree, argv: ['--full'] })

			expect(callsOf(state)).toEqual([CHANGED_RUN, CHANGED_RUN])
		})

		it('G-15 an unrebasable lot whose fast list holds no test step → no part written', async () => {
			const { lot } = exemptLot({ step: { name: 'check', run: 'true' } })
			commitIn({ lot, files: { 'src/a.ts': 'export const a = 1\n' } })

			const result = await runGate({ cwd: lot.worktree, argv: [] })

			expect(result.exitCode).toBe(0)
			expect(existsSync(join(lot.lotFolder, STORE_FILES.tests))).toBe(false)
		})
	},
)
