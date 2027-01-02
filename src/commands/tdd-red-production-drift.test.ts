/**
 * `tdd red` and the last edit station: which end it compares with, and what a refused red leaves behind.
 */
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { countRuns, createCounter } from '../../test/scratch-checks.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import {
	ADD,
	FAILING_TEST,
	REFORMATTED_ADD,
	REORDERED_ADD,
	TEST_FILE,
} from '../../test/tdd-drift-lot.constants.ts'
import * as drift from '../../test/tdd-drift-lot.ts'
import { stepEventKindsOf } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { shellQuote } from '../lib/shell-quote.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const ANCHORS = [
	{
		title: "a review's end is no anchor, though it holds the changed production",
		arrange: async () => {
			const made = await drift.redTakenLot()
			const end = drift.lastEndOf(made.lot)
			drift.put({ root: made.root, file: 'src/add.ts', content: REORDERED_ADD })
			drift.commitAll(made.root)
			await drift.runStation({ ...made, station: 'test-reviewer' })
			return { made, end }
		},
	},
	{
		title: "an implementer-strong's end is one",
		arrange: async () => {
			const made = await drift.redTakenLot()
			await drift.runStation({
				...made,
				station: 'implementer-strong',
				change: () => drift.put({ root: made.root, file: 'src/add.ts', content: REORDERED_ADD }),
			})
			drift.put({ root: made.root, file: 'src/add.ts', content: ADD })
			return { made, end: drift.lastEndOf(made.lot) }
		},
	},
	{
		title: 'an end recorded alone is no anchor',
		arrange: async () => {
			const made = await drift.writerEndedLot()
			const end = drift.lastEndOf(made.lot)
			drift.put({ root: made.root, file: 'src/add.ts', content: REORDERED_ADD })
			drift.recordRaw({ ...made, kind: 'station.end', run: 'alone' })
			return { made, end }
		},
	},
	{
		title: 'an edit station with nothing changed is no anchor',
		arrange: async () => {
			const made = await drift.writerEndedLot()
			const end = drift.lastEndOf(made.lot)
			drift.put({ root: made.root, file: 'src/add.ts', content: REORDERED_ADD })
			drift.commitAll(made.root)
			await drift.runStation({ ...made, station: 'test-writer' })
			return { made, end }
		},
	},
]

/** A lot whose test-writer ended and whose production changed after it, its first red taken before. */
async function changedAfterEnd(): Promise<{ root: string; lot: StationLot }> {
	const made = await drift.redTakenLot()
	drift.put({ root: made.root, file: 'src/add.ts', content: REORDERED_ADD })
	return made
}

function ledgerTextOf(root: string): string | undefined {
	const file = join(root, '.git', 'dialecte-tdd.json')
	return existsSync(file) ? readFileSync(file, 'utf8') : undefined
}

/** A pre-commit hook of `root` that formats `src/add.ts`, as a person's own formatter hook does. */
function addFormatHook(root: string): void {
	const hooks = temporaryFolder('dialecte-hooks-')
	const formatted = join(hooks, 'formatted.ts')
	writeFileSync(formatted, REFORMATTED_ADD)
	const hook = join(hooks, 'pre-commit')
	writeFileSync(hook, `#!/bin/sh\ncp ${shellQuote(formatted)} src/add.ts\ngit add src/add.ts\n`)
	chmodSync(hook, 0o755)
	git({ root, args: ['config', 'core.hooksPath', hooks] })
}

/** The implementer's work of a lot, ended; then committed with the hooks of the repository run. */
async function committedAfterImplementer(
	hook: (root: string) => void,
): Promise<{ root: string; lot: StationLot }> {
	const made = await drift.implementerEndedLot({
		change: (root) => drift.put({ root, file: 'src/add.ts', content: REORDERED_ADD }),
	})
	hook(made.root)
	git({ root: made.root, args: ['add', '-A'] })
	git({ root: made.root, args: ['commit', '-q', '-m', 'feat: the lot'] })
	return made
}

describe('tdd red: the station it compares with', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each(ANCHORS)('$title → the station before it is named', async ({ arrange }) => {
		const { made, end } = await arrange()

		const answer = await drift.redIn({ root: made.root })

		const head = `tdd red: refused: production changed after the last edit station ended (${end.station}, run ${end.run}, ${end.at}) `
		expect({
			exitCode: answer.exitCode,
			head: answer.output.slice(0, head.length),
			files: drift.driftAnswerOf(answer).files,
		}).toEqual({ exitCode: 2, head, files: ['  production: src/add.ts'] })
	})
})

describe('tdd red: what a refused red leaves', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each([
		{ title: 'a whole red', words: [] },
		{ title: 'a red naming the test file', words: [TEST_FILE] },
	])('$title over changed production → nothing written; put back, taken', async ({ words }) => {
		const made = await changedAfterEnd()
		const ledger = ledgerTextOf(made.root)
		const steps = stepEventKindsOf(made.root)
		const { tree } = drift.lastEndOf(made.lot)

		const refused = await drift.redIn({ root: made.root, words })
		const left = { ledger: ledgerTextOf(made.root), steps: stepEventKindsOf(made.root) }
		const handed = git({ root: made.root, args: ['show', `${tree}:src/add.ts`] })
		drift.put({ root: made.root, file: 'src/add.ts', content: handed })
		const restored = await drift.redIn({ root: made.root, words })

		expect({ refused: refused.exitCode, left, restored: restored.exitCode }).toEqual({
			refused: 2,
			left: { ledger, steps },
			restored: 0,
		})
	})

	it("a hook formats production at the commit → refused; undone, taken; made in an implementer's run, taken", async () => {
		const made = await committedAfterImplementer(addFormatHook)
		const { tree } = drift.lastEndOf(made.lot)

		const refused = await drift.redIn({ root: made.root })
		drift.put({
			root: made.root,
			file: 'src/add.ts',
			content: git({ root: made.root, args: ['show', `${tree}:src/add.ts`] }),
		})
		const undone = await drift.redIn({ root: made.root })
		await drift.runStation({
			...made,
			station: 'implementer',
			change: () => drift.put({ root: made.root, file: 'src/add.ts', content: REFORMATTED_ADD }),
		})
		const again = await drift.redIn({ root: made.root })

		expect([refused, undone, again].map(drift.driftAnswerOf)).toEqual([
			{ exitCode: 2, files: ['  production: src/add.ts'], marked: [] },
			{ exitCode: 0, files: [], marked: [] },
			{ exitCode: 0, files: [], marked: [] },
		])
	})

	it('the same commit with no hook → taken, no line', async () => {
		const made = await committedAfterImplementer(() => undefined)

		const answer = await drift.redIn({ root: made.root })

		expect(drift.driftAnswerOf(answer)).toEqual({ exitCode: 0, files: [], marked: [] })
	})

	it('an ordinary lot of two turns → no line, no mark on any receipt', async () => {
		const made = await drift.writerEndedLot()
		const first = await drift.redIn({ root: made.root })
		drift.commitAll(made.root)
		await drift.runStation({
			...made,
			station: 'implementer',
			change: () => drift.put({ root: made.root, file: 'src/add.ts', content: REORDERED_ADD }),
		})
		drift.commitAll(made.root)
		await drift.startStation({ ...made, station: 'test-writer' })
		drift.put({
			root: made.root,
			file: TEST_FILE,
			content: `${FAILING_TEST}it('two → five', () => { expect(add(2, 2)).toBe(5) })\n`,
		})
		const inside = await drift.redIn({ root: made.root })
		await drift.endStation({ ...made, station: 'test-writer' })
		const after = await drift.redIn({ root: made.root })

		const quiet = { exitCode: 0, files: [], marked: [] }
		expect({
			reds: [first, inside, after].map(drift.driftAnswerOf),
			marked: ledgerTextOf(made.root)?.includes('driftUnchecked'),
		}).toEqual({ reds: [quiet, quiet, quiet], marked: false })
	})

	it('a refused red runs neither the check step nor the rules step', async () => {
		const check = createCounter()
		const rules = createCounter()
		const hook = [
			{ name: 'check', run: `echo run >> ${shellQuote(check)}` },
			{ name: 'rules', run: `echo rules >> ${shellQuote(rules)}` },
		]
		const made = await drift.writerEndedLot({ dialecte: { gate: { hook } } })
		drift.put({ root: made.root, file: 'src/add.ts', content: REORDERED_ADD })

		const refused = await drift.redIn({ root: made.root })

		expect({
			exitCode: refused.exitCode,
			check: countRuns(check),
			rules: countRuns(rules),
		}).toEqual({ exitCode: 2, check: 0, rules: 0 })
	})

	it('the change made inside an implementer run, then ended → taken', async () => {
		const made = await drift.implementerEndedLot({
			change: (root) => drift.put({ root, file: 'src/add.ts', content: REORDERED_ADD }),
		})

		const answer = await drift.redIn({ root: made.root })

		expect(drift.driftAnswerOf(answer)).toEqual({ exitCode: 0, files: [], marked: [] })
	})

	it('another lot base under --json → taken, the answer parses, no ! line', async () => {
		const made = await drift.writerEndedLot()
		drift.rebaseOnMovedBase({ root: made.root })

		const answer = await drift.redIn({ root: made.root, words: ['--json'] })

		expect({
			exitCode: answer.exitCode,
			parses: typeof JSON.parse(answer.output),
			marked: drift.driftAnswerOf(answer).marked,
		}).toEqual({ exitCode: 0, parses: 'object', marked: [] })
	})

	it('outside a lot → taken, no line', async () => {
		const root = createVitestPackage({ files: { 'src/add.ts': ADD } })
		drift.put({ root, file: TEST_FILE, content: FAILING_TEST })
		drift.put({ root, file: 'src/add.ts', content: REORDERED_ADD })

		const answer = await drift.redIn({ root })

		expect(drift.driftAnswerOf(answer)).toEqual({ exitCode: 0, files: [], marked: [] })
	})
})
