/**
 * `lot review`'s tests line says what its gate left out (FSR-1): a step skipped with its reason, and a gate part of
 * another tree. Real `gate` runs in a landed lot's worktree; the lists are the default ones.
 */
import { chmodSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { landedLot } from '../../test/lot-review.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { SHORT_SHA_LENGTH } from '../lib/gate-records/gate-records.constants.ts'
import { runGate } from './gate.ts'
import { runLotReview } from './lot-review.ts'

import { describe, expect, it } from 'vitest'

import type { LandedLot } from '../../test/lot-review.types.ts'

const PACKAGE_JSON = {
	name: 'demo',
	scripts: { check: 'true', build: 'true' },
	dialecte: { gate: { skip: { skills: 'no skills here' } } },
}

/** A landed lot whose package opts `skills` out, with a `vitest` for its test step that git does not see. */
function skippingLot(): LandedLot {
	const lot = landedLot({ packageJson: PACKAGE_JSON })
	const exclude = resolve(
		lot.worktree,
		git({ root: lot.worktree, args: ['rev-parse', '--git-path', 'info/exclude'] }).trim(),
	)
	writeFileSync(exclude, `${readFileSync(exclude, 'utf8')}\nnode_modules\n`)
	writeFiles({
		root: lot.worktree,
		files: { 'node_modules/.bin/vitest': "#!/bin/sh\necho ' Tests  1 passed (1)'\n" },
	})
	chmodSync(join(lot.worktree, 'node_modules', '.bin', 'vitest'), 0o755)
	return lot
}

function reviewTestsLine(lot: LandedLot): string | undefined {
	const { host } = recordingHost({ existing: lot.changeRequest })
	const result = runLotReview({
		cwd: lot.workspace.repository,
		argv: [LOT_NAME, '--no-open'],
		host,
	})
	return result.output.split('\n').find((line) => line.startsWith('tests: '))
}

function nothing(): void {}

/** The gate part is then of another tree. */
function commitsAFile(worktree: string): void {
	writeFiles({ root: worktree, files: { 'src/after.py': 'after = 1\n' } })
	git({ root: worktree, args: ['add', 'src/after.py'] })
	git({ root: worktree, args: ['commit', '-qm', 'feat: after'] })
}

type GateMode = 'fast' | 'release'

type ReviewCase = {
	/** The gates the row is seen with, each in a lot of its own. */
	modes: GateMode[]
	/** What happens to the worktree between the gate and the review. */
	since: (worktree: string) => void
	/** What the line says after the head the gate ran on. */
	after: string
}

/** One lot's gate, then its review: the landed head written as `HEAD` in the tests line. */
async function reviewed(params: { mode: GateMode; since: ReviewCase['since'] }) {
	const { mode, since } = params
	const lot = skippingLot()
	const gate = await runGate({ cwd: lot.worktree, argv: [`--${mode}`] })
	since(lot.worktree)
	const line = reviewTestsLine(lot)?.replace(lot.head.slice(0, SHORT_SHA_LENGTH), 'HEAD')
	return { exitCode: gate.exitCode, line }
}

const CASES: [string, ReviewCase][] = [
	[
		'`runLotReview`, a step skipped with its reason -> its tests line shows the step, the reason and the gate',
		{
			modes: ['fast'],
			since: nothing,
			after: ' · skipped skills: no skills here (gate --fast)',
		},
	],
	[
		'`runLotReview`, a gate part of another tree -> `not run on this tree` on the tests line',
		{
			// the release record is read apart from the others
			modes: ['fast', 'release'],
			since: commitsAFile,
			// what that gate skipped was of the other tree too
			after: ' (not run on this tree)',
		},
	],
	[
		'`runLotReview`, a step skipped with its reason in a `--release` gate -> its tests line shows the step, the reason and `release`',
		{
			modes: ['release'],
			since: nothing,
			after: ' · skipped skills: no skills here (gate --release)',
		},
	],
]

describe(
	'lot review - what the gate of the tests line left out',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it.each(CASES)('%s', async (_title, { modes, since, after }) => {
			const observed = []
			for (const mode of modes) {
				const seen = await reviewed({ mode, since })
				observed.push(seen)
			}

			expect(observed).toEqual(
				modes.map((mode) => ({
					exitCode: 0,
					line: `tests: tdd 1 case(s) (1 green) · gate ${mode} on HEAD${after}`,
				})),
			)
		})
	},
)
