/**
 * `resolveGateBase` rule 2 against a run marker naming a pid that runs: a reused pid (another start time) is no live
 * run, so the run's base is ignored; a pid with no recorded start time cannot be told from a reused one, so the hook
 * run is refused, naming the writer.
 */
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../../test/scratch-checks.constants.ts'
import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import {
	COMMIT_SCRIPT_FILE,
	HANDOVER_LOCK_FILE,
	HANDOVER_RUN_MARKER_FILE,
} from '../handover/handover.constants.ts'
import { resolveGateBase } from './gate-base.ts'

import { describe, expect, it } from 'vitest'

const OTHER_START_TIME = 'Thu Jan  1 00:00:00 1970'

/** A repository with `start` on main, then a branch `feature` holding one more commit; the root and `start`. */
function featureRepository(): { root: string; start: string } {
	const root = createScratchRepository()
	const start = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
	git({ root, args: ['checkout', '-q', '-b', 'feature'] })
	git({ root, args: ['commit', '-q', '--allow-empty', '-m', 'feat: first'] })
	return { root, start }
}

/** A hand-over folder the repository's lock names, with a run marker holding `marker` as written; the folder. */
function startRunMarkedAs(params: {
	root: string
	marker: { pid: number; startTime?: string }
}): string {
	const folder = temporaryFolder('dialecte-handover-')
	writeFiles({ root: folder, files: { [COMMIT_SCRIPT_FILE]: '#!/bin/sh\nexit 0\n' } })
	writeFiles({
		root: params.root,
		files: { [`.git/${HANDOVER_LOCK_FILE}`]: `${folder}/${COMMIT_SCRIPT_FILE}\n` },
	})
	writeFiles({
		root: folder,
		files: {
			[HANDOVER_RUN_MARKER_FILE]: `${JSON.stringify({ ...params.marker, startedAt: '2026-11-08T10:00:00.000Z' })}\n`,
		},
	})
	return folder
}

describe(
	'resolveGateBase rule 2: a run marker naming a pid that runs',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('a reused pid (the marker records another start time) → ignored, the reason says no live hand-over run', () => {
			const { root, start } = featureRepository()
			const folder = startRunMarkedAs({
				root,
				marker: { pid: process.ppid, startTime: OTHER_START_TIME },
			})

			expect(resolveGateBase({ root, handoverBase: { commit: start, folder } })).toEqual({
				commit: start,
				source: 'base-branch',
				ignored: expect.stringMatching(/no live hand-over run/),
			})
		})

		it('a pid that runs and no start time recorded → a refusal naming the writer, never a base', () => {
			const { root, start } = featureRepository()
			const folder = startRunMarkedAs({ root, marker: { pid: process.ppid } })

			expect(resolveGateBase({ root, handoverBase: { commit: start, folder } })).toEqual({
				refusal: expect.stringMatching(
					new RegExp(`could not confirm writer ${process.ppid}: .+; run again`),
				),
			})
		})
	},
)
