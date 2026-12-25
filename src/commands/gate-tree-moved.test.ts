/**
 * The gate records nothing for a tree that moved while its steps ran: a plain `gate --fast` whose step edits a tracked
 * file exits 1 with the tree-moved line (the one line tdd prints, with the gate's own verb) and stores no record.
 */
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import {
	countingStep,
	createCounter,
	createGatePackage,
	runGateIn,
} from '../../test/scratch-checks.ts'
import { treeOfWorkingFiles } from '../../test/scratch-tree.ts'
import { createStepLot, eventsOfStep } from '../../test/step-events-lot.ts'
import { readTreeRecords } from '../lib/gate-records/check-store.ts'
import { runGate } from './gate.ts'

import { describe, expect, it } from 'vitest'

describe('gate records only the tree it judged', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('gate --fast whose step edits a tracked file (draftCheckedRun) → exit 1 with the tree-moved line, no record for either tree', async () => {
		const steps = [countingStep({ counter: createCounter(), edits: 'src/a.ts' })]
		const root = createGatePackage({ fast: steps, files: { 'src/a.ts': 'export {}\n' } })
		const before = treeOfWorkingFiles(root)

		const result = await runGateIn({ cwd: root, argv: ['--fast'] })
		const after = treeOfWorkingFiles(root)

		expect({
			exitCode: result.exitCode,
			line: /^the tree moved during the run: gate --fast judged [0-9a-f]+, the tree is [0-9a-f]+; nothing was recorded; run it again$/m.test(
				result.output,
			),
			records: [readTreeRecords({ root, tree: before }), readTreeRecords({ root, tree: after })],
		}).toEqual({ exitCode: 1, line: true, records: [[], []] })
	})

	it('gate --fast in a lot whose step edits a tracked file (draftCheckedRun) → its step ends with the outcome tree moved and no exit, as tdd ends one', async () => {
		const lot = createStepLot({
			fast: [{ name: 'edits', run: 'printf x >> src/a.ts' }],
			files: { 'src/a.ts': 'export {}\n' },
		})

		const result = await runGate({ cwd: lot.worktree, argv: ['--fast'] })
		const [end] = eventsOfStep({ lot, step: 'gate-fast' })
			.filter((event) => event.kind === 'step.end')
			.slice(-1)

		expect({ exitCode: result.exitCode, outcome: end?.outcome, endExit: end?.exit }).toEqual({
			exitCode: 1,
			outcome: 'tree moved',
			endExit: undefined,
		})
	})
})
