/**
 * Which test files arrived with the base since the lot's cut (git only, no runner), and which failures on the base copy
 * are the base's own judgement of a case.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createCutLot, landOnMain, mergeMain, recordCut } from '../../../test/moved-base-lot.ts'
import { presenceOf } from '../../../test/presence.ts'
import { git } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { arrivedTestFilesOf } from './arrived-tests.ts'
import { failedOnBaseOf } from './base-red.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { MovedBaseLot } from '../../../test/moved-base-lot.types.ts'
import type { CaseFailure } from './tdd.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const ARRIVED_NO_CUT =
	"the lot's identity records no cut, so the test files that arrived with the base are not known"

const ARRIVED_NO_FROM =
	"the lot's recorded cut {cut} shares no history with the base {base}: the test files that arrived with it are not known"

const AT_THE_CUT = {
	'src/b.test.ts': 'export const B = 1\n',
	'src/c.test.ts': 'export const C = 1\n',
	'src/d.test.ts': 'export const D = 1\n',
}

/** The cut the lot's identity records: `main`'s commit, the fixed one (no commit here), none, or one of another history. */
type RecordedCut = 'commit' | 'fixed' | 'none' | 'unrelated'

/** A commit with no parent: it shares no history with `main`. */
function unrelatedCommitOf(root: string): string {
	return git({ root, args: ['commit-tree', '-m', 'unrelated', 'HEAD^{tree}'] }).trim()
}

/**
 * A lot whose `main` moved (unless `moved` is false), merged in, the lot then changing `src/d.test.ts`; with the folder
 * of its store lot (undefined when `stored` is false) and the commit its identity records when it shares no history.
 */
function sceneOf(params: {
	moved: boolean
	recorded: RecordedCut
	stored: boolean
	/** `main` also adds a copy of `src/b.test.ts` as it was, and git is set to report copies. */
	copied: boolean
}): MovedBaseLot & { lotFolder: string | undefined; unrelated: string } {
	const made = createCutLot({ files: AT_THE_CUT, recordCut: params.recorded === 'commit' })
	const { root, lot } = made
	if (params.recorded === 'none') recordCut({ lot, commit: null })
	const unrelated = unrelatedCommitOf(root)
	if (params.recorded === 'unrelated') recordCut({ lot, commit: unrelated })
	if (params.moved) {
		landOnMain({
			root,
			files: {
				'src/a.test.ts': 'export const A = 1\n',
				'src/b.test.ts': 'export const B = 2\n',
				'test/h.ts': 'export const H = 1\n',
				'src/d.test.ts': 'export const D = 2\n',
				...(params.copied && { 'src/e.test.ts': AT_THE_CUT['src/b.test.ts'] }),
			},
			deleted: ['src/c.test.ts'],
		})
		mergeMain({ root })
	}
	writeFileSync(join(root, 'src/d.test.ts'), 'export const D = 3\n')
	if (params.copied) git({ root, args: ['config', 'diff.renames', 'copies'] })
	return { ...made, lotFolder: params.stored ? lot.lotFolder : undefined, unrelated }
}

type Row = {
	title: string
	moved?: boolean
	recorded?: RecordedCut
	atLotBase?: boolean
	targetFiles?: string[]
	targetCases?: Array<{ file: string; name: string }>
	/** False: the worktree has no store lot. */
	stored?: false
	copied?: true
	expected: (commits: { cut: string; base: string; unrelated: string }) => unknown
}

function skipped(): unknown {
	return { skip: true }
}

const ROWS: Row[] = [
	{
		title: 'U1 the test files added and changed on the base, the lot’s own left out',
		expected: ({ cut }) => ({ from: cut, files: ['src/a.test.ts', 'src/b.test.ts'] }),
	},
	{
		title: 'U12 a test file the base added as a copy, with git reporting copies',
		copied: true,
		expected: ({ cut }) => ({
			from: cut,
			files: ['src/a.test.ts', 'src/b.test.ts', 'src/e.test.ts'],
		}),
	},
	{ title: 'U2 the base not moved', moved: false, expected: skipped },
	{ title: 'U3 a recorded cut that is no commit here', recorded: 'fixed', expected: skipped },
	{ title: 'U4 a targeted run', targetFiles: ['src/a.test.ts'], expected: skipped },
	{
		title: 'U4b a run targeted at a case alone',
		targetCases: [{ file: 'src/a.test.ts', name: 'a' }],
		expected: skipped,
	},
	{ title: 'U11 a worktree with no store lot', stored: false, expected: skipped },
	{ title: 'U5 a run not at the lot base', atLotBase: false, expected: skipped },
	{
		title: 'U6 an identity that records no cut',
		recorded: 'none',
		expected: () => ({ refusal: ARRIVED_NO_CUT }),
	},
	{
		title: 'U10 a recorded cut that shares no history with the base',
		recorded: 'unrelated',
		expected: ({ base, unrelated }) => ({
			refusal: fillMessage({
				template: ARRIVED_NO_FROM,
				values: { cut: unrelated.slice(0, 12), base: base.slice(0, 12) },
			}),
		}),
	},
]

describe('arrivedTestFilesOf', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$title', (row) => {
		const { root, cut, lotFolder, unrelated } = sceneOf({
			moved: row.moved ?? true,
			recorded: row.recorded ?? 'commit',
			stored: row.stored ?? true,
			copied: row.copied ?? false,
		})
		const base = git({ root, args: ['merge-base', 'HEAD', 'main'] }).trim()
		const presence = presenceOf({ root, base })

		expect(
			arrivedTestFilesOf({
				root,
				base,
				atLotBase: row.atLotBase ?? true,
				targets: { cases: row.targetCases ?? [], files: row.targetFiles ?? [], named: [] },
				presence,
				lotFolder,
			}),
		).toEqual(row.expected({ cut, base, unrelated }))
	})
})

const FAILURES: Array<{ title: string; failure: CaseFailure | undefined; judged: boolean }> = [
	{ title: 'U7a a failure with no error object', failure: undefined, judged: true },
	{
		title: 'U7b a timeout',
		failure: { kind: 'timeout', message: 'timed out' },
		judged: false,
	},
	{
		title: 'U7c an input the copy lacks',
		failure: { kind: 'error', message: 'no such file', missingInput: true },
		judged: false,
	},
	{ title: 'U7d a thrown error', failure: { kind: 'error', message: 'boom' }, judged: true },
]

describe('failedOnBaseOf', () => {
	it.each(FAILURES)('$title', ({ failure, judged }) => {
		expect(failedOnBaseOf(failure)).toBe(judged)
	})
})
