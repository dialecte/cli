/** `lot start --dry-run` on a base whose package.json git cannot read: refused naming the read, nothing created. */

import { deleteBlobObject } from '../../test/blob-gone.ts'
import { createRiskWorkspace } from '../../test/lot-start-risk-workspace.ts'
import {
	DECLARED_SCOPE,
	DECLARING_PACKAGE_JSON,
	NOTHING_CREATED,
} from '../../test/lot-start-risk.constants.ts'
import { createdBy, withLines } from '../../test/lot-start-workspace.ts'
import { START_NOW } from '../../test/lot-start.constants.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const START_CASES = {
	'G6: the base lists package.json but its blob is gone -> exit 1, the read named, no claim, no folder, no worktree':
		{
			packageJson: DECLARING_PACKAGE_JSON,
			scope: DECLARED_SCOPE,
		},
}

describe('lot start --dry-run, a base that cannot be read', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(Object.entries(START_CASES))('%s', (_title, row) => {
		const start = createRiskWorkspace({ packageJson: row.packageJson, scope: row.scope })
		const base = git({ root: start.repository, args: ['rev-parse', 'main'] }).trim()
		deleteBlobObject({ root: start.repository, commit: base, path: 'package.json' })

		expect({
			...withLines(
				runLot({
					cwd: start.cwd,
					argv: ['start', start.workspace.briefPath, '--dry-run'],
					now: START_NOW,
				}),
			),
			created: createdBy(start),
		}).toEqual({
			exitCode: 1,
			lines: [
				`lot start: the shared areas of the base cannot be read: git show ${base}:./package.json in ${start.repository}`,
			],
			created: NOTHING_CREATED,
		})
	})
})
