/** A high-risk area that meets a broken setting tells the kind of its fault, never its text. */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	briefWith,
	checkArgumentsOf,
	createBriefWorkspace,
	writeStoreLot,
} from '../../test/brief-workspace.ts'
import { addWorktreeFolder } from '../../test/lot-stores.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { refreshReviewRecord } from '../lib/review-rounds/review-record.ts'
import { tryDeriveLotRiskClass } from '../lib/risk/derive-lot-risk-class.ts'
import { checkBrief } from '../lib/store/brief.ts'
import { overlapGoAheadRefusal } from '../lib/store/lot-overlaps.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { BriefWorkspace } from '../../test/brief-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A manifest that is not JSON, its value a fake one: a bare word, which the parser gives no position for. */
const BROKEN = '{ "name": "x", "Setting": FAKE-VALUE }\n'

/** A manifest that parses. */
const GOOD = '{ "name": "scratch" }\n'

/** A manifest whose reference pattern does not compile, its text a fake one. */
const BROKEN_PATTERN = `${JSON.stringify({ name: 'scratch', dialecte: { referencePatterns: ['(FAKE-VALUE'] } })}\n`

const LOT_NAME = '0092-broken-setting'

/** Writes `text` as the folder's package.json and commits it there. */
function commitManifest(params: { root: string; text: string; message: string }): void {
	const { root, message } = params
	writeFileSync(join(root, 'package.json'), params.text)
	git({ root, args: ['add', 'package.json'] })
	git({ root, args: ['commit', '-qm', message] })
}

/** A workspace whose repository's package.json holds the pattern that does not compile. */
function workspaceWithBrokenPattern(): BriefWorkspace {
	const workspace = createBriefWorkspace()
	writeFileSync(join(workspace.repository, 'package.json'), BROKEN_PATTERN)
	return workspace
}

/** A store lot cut from a commit whose package.json is BROKEN, both trees holding a good one since. */
function deriveOverBrokenBase(): unknown {
	const workspace = createBriefWorkspace()
	const { repository } = workspace
	commitManifest({ root: repository, text: BROKEN, message: 'chore: a broken manifest' })
	const cut = git({ root: repository, args: ['rev-parse', 'HEAD'] }).trim()
	const worktree = addWorktreeFolder({ workspace, folderName: LOT_NAME })
	const folder = writeStoreLot({
		workspace,
		name: LOT_NAME,
		scope: ['src/'],
		worktree,
		repository,
		base: { ref: 'main', commit: cut },
	})
	// two messages: the same commit on both branches would move the lot base onto it
	commitManifest({ root: worktree, text: GOOD, message: 'chore: the lot manifest' })
	commitManifest({ root: repository, text: GOOD, message: 'chore: the main manifest' })

	const warned = tryDeriveLotRiskClass({ folder, cwd: worktree }) as { warning?: string }

	return { warning: warned.warning?.replace(cut, '<base>') }
}

function checkOverBrokenPattern(): unknown {
	const workspace = workspaceWithBrokenPattern()
	const brief = briefWith({ summary: 'Reads the file once.' })

	return checkBrief(checkArgumentsOf({ workspace, brief })).refused
}

function goAheadOverBrokenPattern(): unknown {
	const workspace = workspaceWithBrokenPattern()

	return overlapGoAheadRefusal({
		root: workspace.repository,
		verb: 'scope',
		by: 'reviewer',
		reason: 'they share a folder',
		ids: new Set(),
	})
}

/** The pattern in the lot's worktree, one verify line in its folder: with no word to check, nothing compiles it. */
function refreshOverBrokenPattern(): unknown {
	const workspace = createBriefWorkspace()
	const { repository } = workspace
	const worktree = addWorktreeFolder({ workspace, folderName: LOT_NAME })
	writeFileSync(join(worktree, 'package.json'), BROKEN_PATTERN)
	const folder = writeStoreLot({
		workspace,
		name: LOT_NAME,
		scope: ['src/'],
		worktree,
		repository,
	})
	const verifyLine = { at: '2026-01-01T00:00:00.000Z', by: 'reviewer' }
	writeFileSync(join(folder, STORE_FILES.verify), `${JSON.stringify(verifyLine)}\n`)

	return refreshReviewRecord({ folder })
}

describe('a high-risk area over a setting it cannot parse', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<{ name: string; observe: () => unknown; expected: unknown }>([
		{
			name: "H1: a lot base whose package.json is not JSON, the risk class → not derived, the commit's file",
			observe: deriveOverBrokenBase,
			expected: {
				warning: '! risk class not derived: <base>:package.json cannot be read: it is not JSON',
			},
		},
		{
			name: 'H2: a reference pattern that does not compile, a brief check → the summary not checked, the setting and the entry',
			observe: checkOverBrokenPattern,
			expected: [
				{
					field: 'summary',
					rule: 'public-text',
					detail:
						'summary not checked: dialecte.referencePatterns, entry #0 is not a valid regular expression',
				},
			],
		},
		{
			name: 'H3: the same pattern, an overlap go-ahead → --by not checked, the setting and the entry',
			observe: goAheadOverBrokenPattern,
			expected:
				'lot scope: --by not checked: dialecte.referencePatterns, entry #0 is not a valid regular expression: nothing written',
		},
		{
			name: 'H4: the same pattern, a review record refresh → not written, the setting and the entry',
			observe: refreshOverBrokenPattern,
			expected:
				'! review.jsonl not written: dialecte.referencePatterns, entry #0 is not a valid regular expression',
		},
	])('$name', ({ observe, expected }) => {
		const observed = observe()

		expect(observed).toEqual(expected)
	})
})
