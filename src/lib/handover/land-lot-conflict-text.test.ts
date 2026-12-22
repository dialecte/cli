/**
 * What a landing's conflict refusal tells the person to do: a linear lot is rebased by hand and landed again, a lot that
 * holds a merge takes origin's base by merging it again, never the reverse; a stack's rebase conflict names its by-hand
 * rebase. The lines are read by their route phrases, not restated whole.
 */
import {
	landingRepository,
	landOnOrigin,
	parentChangeRequest,
	recordingHost,
	stackedRepository,
	storeLandingRepository,
} from '../../../test/land-lot.ts'
import { commitIn, mergeResolving } from '../../../test/landing-repository.ts'
import { git, writeFiles } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { landLot } from './land-lot.ts'

import { describe, expect, it } from 'vitest'

import type { LandingRepository } from '../../../test/land-lot.types.ts'

const NOW = new Date('2026-12-22T09:00:00Z')

/** The phrases of the by-hand rebase route, in the order a person follows them. */
const REBASE_ROUTE = [
	'git rebase origin/main',
	"resolve in the lot's own commits",
	'dialecte tdd green',
	'land again',
]

/** `landLot` of the lot `feat/x` into main through a recording host. */
function land(repository: LandingRepository) {
	return landLot({
		...repository,
		lot: '0001-repo-x',
		branch: 'feat/x',
		base: 'main',
		host: recordingHost().host,
		now: NOW,
	})
}

/** The one line of a landing that names a conflict. */
function conflictLineOf(lines: string[]): string {
	return lines.find((line) => line.includes('conflict')) ?? 'no line names a conflict'
}

/** A linear lot whose rebase conflicts where the forecast said clean: it changes README.md and changes it back. */
function rebaseConflictingLot(): LandingRepository {
	const repository = landingRepository()
	commitIn({
		root: repository.worktree,
		files: { 'README.md': 'lot\n' },
		message: 'docs: lot',
	})
	commitIn({
		root: repository.worktree,
		files: { 'README.md': 'scratch\n' },
		message: 'docs: back',
	})
	landOnOrigin({
		origin: repository.origin,
		files: { 'README.md': 'origin\n' },
	})
	return repository
}

/** A linear lot whose merge with origin conflicts in README.md: the forecast refuses. */
function forecastConflictingLinearLot(): LandingRepository {
	const repository = landingRepository()
	commitIn({
		root: repository.worktree,
		files: { 'README.md': 'lot\n' },
		message: 'docs: lot',
	})
	landOnOrigin({
		origin: repository.origin,
		files: { 'README.md': 'origin\n' },
	})
	return repository
}

/** A store lot whose merge of origin resolved a conflict on src/x.ts, origin's main then moved on `src/x.ts` again. */
function mergeShapedConflictingLot(): LandingRepository {
	const repository = storeLandingRepository()
	landOnOrigin({
		origin: repository.origin,
		files: { 'src/x.ts': 'export const x = 2\n' },
	})
	git({ root: repository.worktree, args: ['fetch', '-q', 'origin'] })
	mergeResolving({
		worktree: repository.worktree,
		topic: 'origin/main',
		files: { 'src/x.ts': 'export const x = 3\n' },
	})
	landOnOrigin({
		origin: repository.origin,
		files: { 'src/x.ts': 'export const x = 4\n' },
		message: 'feat(x): x answers four',
	})
	return repository
}

/** The phrases `line` holds, in order, each as found or missing. */
function routeOf(params: { line: string; phrases: string[] }): Record<string, boolean> {
	return Object.fromEntries(params.phrases.map((phrase) => [phrase, params.line.includes(phrase)]))
}

/** The expectation of `phrases` all found: each one `true`. */
function allFound(phrases: string[]): Record<string, boolean> {
	return Object.fromEntries(phrases.map((phrase) => [phrase, true]))
}

describe(
	'lot land: a conflict refusal names the route of the lot shape',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each([
			{
				title: 'T-1 a linear lot whose rebase onto origin conflicts at the move',
				lot: rebaseConflictingLot,
				prefix: 'lot land: rebasing onto origin/main conflicts in',
			},
			{
				title: 'T-2 a linear lot whose forecast conflicts with origin',
				lot: forecastConflictingLinearLot,
				prefix: 'lot land: the lot conflicts with origin/main in',
			},
		])(
			'$title -> its prefix kept, the by-hand rebase route, never merging origin into the lot',
			(row) => {
				const landed = land(row.lot())

				const line = conflictLineOf(landed.lines)
				expect({
					exitCode: landed.exitCode,
					prefix: line.startsWith(row.prefix),
					route: routeOf({ line, phrases: REBASE_ROUTE }),
					mergesOrigin: line.includes('merge origin/main'),
				}).toEqual({
					exitCode: 1,
					prefix: true,
					route: allFound(REBASE_ROUTE),
					mergesOrigin: false,
				})
			},
		)

		it("T-3 a lot that holds a merge whose forecast conflicts with origin -> merge origin into the lot again and resolve, the review checks the merge's own delta, the prefix kept", () => {
			const landed = land(mergeShapedConflictingLot())

			const line = conflictLineOf(landed.lines)
			expect({
				exitCode: landed.exitCode,
				prefix: line.startsWith('lot land: the lot conflicts with origin/main in'),
				again: line.includes('merge origin/main into the lot again and resolve'),
				delta: line.includes("the review checks the merge's own delta"),
				rebases: line.includes('git rebase'),
			}).toEqual({
				exitCode: 1,
				prefix: true,
				again: true,
				delta: true,
				rebases: false,
			})
		})
	},
)

describe(
	'lot land: a stack rebase conflict names the by-hand route',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it("T-6 a child whose rebase onto the parent's new tip conflicts -> the line names running git rebase onto the parent in the lot, resolving, tdd green, landing again, exit 2", () => {
			const stack = stackedRepository({
				childFiles: { 'src/x.ts': 'export const x = 2\n' },
			})
			writeFiles({
				root: stack.parent.worktree,
				files: { 'src/x.ts': 'export const x = 3\n' },
			})
			git({
				root: stack.parent.worktree,
				args: ['commit', '-qam', 'feat(x): x answers three'],
			})
			const host = recordingHost({ parent: parentChangeRequest() })

			const landed = landLot({
				lot: '0002-repo-y',
				worktree: stack.child.worktree,
				branch: 'feat/y',
				base: 'main',
				lotFolder: stack.child.lotFolder,
				host: host.host,
				now: NOW,
			})

			const phrases = [
				'run git rebase feat/x in the lot yourself',
				"resolve in the lot's own commits",
				'dialecte tdd green',
				'land again',
			]
			expect({
				exitCode: landed.exitCode,
				route: routeOf({ line: conflictLineOf(landed.lines), phrases }),
			}).toEqual({ exitCode: 2, route: allFound(phrases) })
		})
	},
)
