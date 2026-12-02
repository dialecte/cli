/**
 * `resolveQualityBase`, one row per step that answers without a store lot or a refusal: the first step that answers
 * wins, so each row sets up the case where every earlier step passes on. The lot (6) and the refusals of 8 and 9 need a
 * lot store or a remote and are `rules-quality-base.test.ts`'s rows.
 */
import {
	QUALITY_PACKAGE_JSON,
	SIZE_FILE,
	SIZE_SOURCE,
} from '../../../test/quality-workspace.constants.ts'
import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { resolveQualityBase } from './quality-base.ts'

import { describe, expect, it } from 'vitest'

import type { RulesBaseSource } from '../rules-base.types.ts'
import type { QualityBaseAnswer } from './quality.types.ts'

/** A package on `main` with one commit after a first one: HEAD~1 is an ancestor of the merge-base. */
function packageOnMain(): string {
	const root = createScratchRepository({ 'package.json': QUALITY_PACKAGE_JSON })
	writeFiles({ root, files: { [SIZE_FILE]: SIZE_SOURCE } })
	git({ root, args: ['add', '-A'] })
	git({ root, args: ['commit', '-q', '-m', 'feat: size'] })
	return root
}

/** The full commit `revision` names in `root`. */
function commitOf(params: { root: string; revision: string }): string {
	return git({ root: params.root, args: ['rev-parse', params.revision] }).trim()
}

type Case = {
	make: () => string
	order?: (root: string) => RulesBaseSource | { failure: string } | undefined
	options?: (root: string) => { flag?: string; noBase?: boolean; handed?: string }
	scoped?: boolean
	expected: (root: string) => QualityBaseAnswer
}

const CASES: Record<string, Case> = {
	'1. no package.json → no answer, no line': {
		make: () => createScratchRepository({ 'notes.md': 'notes\n' }),
		options: () => ({ noBase: true }),
		expected: () => ({}),
	},
	'2. --no-base, a --base given too → the not-run line (the flag pair is the command’s refusal)': {
		make: packageOnMain,
		options: () => ({ noBase: true, flag: 'abc' }),
		expected: () => ({ line: 'quality: not run (--no-base)' }),
	},
	'3. --base, outside any git work tree → that commit, flag': {
		make: () => {
			const root = temporaryFolder('dialecte-plain-')
			writeFiles({ root, files: { 'package.json': QUALITY_PACKAGE_JSON } })
			return root
		},
		options: () => ({ flag: 'c'.repeat(40) }),
		expected: () => ({ base: { commit: 'c'.repeat(40), source: 'flag' } }),
	},
	'4. no git work tree → the not-a-repository line': {
		make: () => {
			const root = temporaryFolder('dialecte-plain-')
			writeFiles({ root, files: { 'package.json': QUALITY_PACKAGE_JSON } })
			return root
		},
		expected: () => ({ line: 'quality: not run (not a git repository)' }),
	},
	'5. no commit yet → the no-commit line': {
		make: () => {
			const root = temporaryFolder('dialecte-unborn-')
			// dialecte-allow raw-git-repository: a repository with no commit at all, which no scratch helper makes
			git({ root, args: ['init', '-q', '-b', 'main'] })
			writeFiles({ root, files: { 'package.json': QUALITY_PACKAGE_JSON } })
			return root
		},
		expected: () => ({ line: 'quality: not run (no commit yet)' }),
	},
	'8. a scoped step, the handed base the upstream merge-base → it, base-branch': {
		make: packageOnMain,
		scoped: true,
		options: (root) => ({ handed: commitOf({ root, revision: 'HEAD' }) }),
		expected: (root) => ({
			base: { commit: commitOf({ root, revision: 'HEAD' }), source: 'base-branch' },
		}),
	},
	'8. a scoped step, the handed base older than the merge-base → it, gate': {
		make: packageOnMain,
		scoped: true,
		options: (root) => ({ handed: commitOf({ root, revision: 'HEAD~1' }) }),
		expected: (root) => ({
			base: { commit: commitOf({ root, revision: 'HEAD~1' }), source: 'gate' },
		}),
	},
	'8. a handed base outside a scoped step → ignored, the upstream merge-base': {
		make: packageOnMain,
		options: (root) => ({ handed: commitOf({ root, revision: 'HEAD~1' }) }),
		expected: (root) => ({
			base: { commit: commitOf({ root, revision: 'HEAD' }), source: 'base-branch' },
		}),
	},
	'9. outside a lot, main present, the order a release tag → the merge-base, HEAD’s own commit, base-branch':
		{
			make: packageOnMain,
			order: () => ({
				commit: 'd'.repeat(40),
				source: 'release-tag',
				tag: '@dialecte/demo@v0.1.0',
			}),
			expected: (root) => ({
				base: { commit: commitOf({ root, revision: 'HEAD' }), source: 'base-branch' },
			}),
		},
}

describe(
	'resolveQualityBase: the first step that answers',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		for (const [title, testCase] of Object.entries(CASES))
			it(title, () => {
				const root = testCase.make()

				const answer = resolveQualityBase({
					root,
					order: testCase.order?.(root),
					scoped: testCase.scoped ?? false,
					...testCase.options?.(root),
				})

				expect(answer).toEqual(testCase.expected(root))
			})
	},
)
