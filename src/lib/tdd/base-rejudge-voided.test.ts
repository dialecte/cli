/** A case whose red a person retired is not re-judged, and the accept written before that does not cover it. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	ADDS,
	LOST_PASS,
	RETIRED_AFTER_ACCEPT_AT,
} from '../../../test/base-rejudge-lot.constants.ts'
import { baseRejudgeLot } from '../../../test/base-rejudge-lot.ts'
import { tddIn } from '../../../test/carry-tdd-workspace.ts'
import { stepOf } from '../../../test/tdd-ledger-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { linesOf } from '../print/print.ts'
import { LOT_FILE } from '../worktree/worktree.constants.ts'
import { rejudgeBaseEvidence } from './base-rejudge.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The case each `accept` entry of the lot file names. */
function acceptedCasesOf(root: string): string[] {
	const text = readFileSync(join(root, LOT_FILE), 'utf8')
	const { accept = [] } = JSON.parse(text) as { accept?: { case: string }[] }
	return accept.map((entry) => entry.case)
}

/** The line that says the case has no receipt, cut before its note. */
const MISSING = `missing receipt  ${ADDS}`

describe('a retired case after a re-judge', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('the accept written before the retirement still in the lot file -> status and the gate miss its receipt', async () => {
		const root = await baseRejudgeLot({
			...LOST_PASS,
			retiredRed: ADDS,
			retiredAt: RETIRED_AFTER_ACCEPT_AT,
		})
		await rejudgeBaseEvidence({ root, now: () => new Date(RETIRED_AFTER_ACCEPT_AT) })

		const status = await tddIn({ cwd: root, argv: ['status'] })
		const step = await stepOf(root)

		expect({
			accepted: acceptedCasesOf(root),
			status: linesOf(status.output).filter((line) => line.startsWith(MISSING)).length,
			gate: step.status,
			gateMissing: step.missing.filter((line) => line.startsWith(MISSING)).length,
		}).toEqual({ accepted: [ADDS], status: 1, gate: 'failed', gateMissing: 1 })
	})
})
