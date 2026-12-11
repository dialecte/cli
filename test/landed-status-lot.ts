/** A CI-first lot landed through its change request, and the `next:` line `lot status` gives it, end to end. */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { runLot } from '../src/commands/lot.ts'
import { LANDING_FILE } from '../src/lib/handover/land-lot.constants.ts'
import { CLI_PACKAGE } from '../src/lib/skills/cli-invocations.constants.ts'
import { recordingHost } from './land-lot.ts'
import { CI_FIRST_WORKFLOW, LANDED_CHANGE_REQUEST } from './landed-status-lot.constants.ts'
import { LOT_NAME } from './lot-describe.constants.ts'
import { changeRequestLot } from './lot-describe.ts'
import { git } from './scratch-repository.ts'

import type { ReadyLot } from './landed-status-lot.types.ts'

/** The worktree's HEAD. */
function headOf(worktree: string): string {
	return git({ root: worktree, args: ['rev-parse', 'HEAD'] }).trim()
}

/** A ready lot in a CI-first repository, its change request landed at the worktree's HEAD. */
export function readyLot(): ReadyLot {
	const lot = changeRequestLot({
		mainFiles: {
			'package.json': `${JSON.stringify({ name: CLI_PACKAGE })}\n`,
			'.github/workflows/ci.yml': CI_FIRST_WORKFLOW,
		},
		registry: 'pending',
	})
	const head = headOf(lot.worktree)
	writeFileSync(
		join(lot.lotFolder, LANDING_FILE),
		JSON.stringify({
			schema: 1,
			...LANDED_CHANGE_REQUEST,
			branch: 'feat/x',
			head,
			replaced: [],
			at: '2026-11-27T09:00:00Z',
		}),
	)
	return { ...lot, head }
}

/** A commit on the lot's branch the landing does not hold. */
export function commitAfterLanding(lot: ReadyLot): string {
	writeFileSync(join(lot.worktree, 'src', 'x.ts'), 'export const x = 2\n')
	git({ root: lot.worktree, args: ['commit', '-qam', 'fix(x): two'] })
	return headOf(lot.worktree)
}

/** The `next:` line of `lot status` for the lot, run with a host so the worktree is read. */
export function statusNextOf(lot: ReadyLot): string | undefined {
	const { host } = recordingHost()
	const result = runLot({ cwd: lot.workspace.repository, argv: ['status', LOT_NAME], host })
	return result.output
		.split('\n')
		.find((line) => line.startsWith('next: '))
		?.slice('next: '.length)
}
