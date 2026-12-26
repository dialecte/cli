/** A verb that catches a parse fault of a settings file or a reference pattern tells its kind, never its text. */
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { wholeFactOf } from '../../test/fact-check-fixtures.ts'
import { factDraft } from '../../test/fact-fixtures.ts'
import {
	commitOnMain,
	createForecastWorkspace,
	startForecastLot,
} from '../../test/forecast-workspace.ts'
import {
	FIRST_EDITED_FILE,
	FIRST_VERIFIER,
	SECOND_VERSION,
} from '../../test/late-fixes-workspace.constants.ts'
import { lotWithStory, verifyTextOf } from '../../test/late-fixes-workspace.ts'
import {
	closing,
	createClosableHandover,
	writeHookRecord,
} from '../../test/lot-close-final-record.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { HANDOVER_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runGateForecast } from '../lib/coordination/gate-forecast.ts'
import { factCheckOf } from '../lib/knowledge/facts/command-check.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A commit hash in a line, which the rows name `<base>`. */
const HASH = /\b[0-9a-f]{40}\b/

/** A manifest that is not JSON, its value a fake one: a bare word, which the parser gives no position for. */
const BROKEN = '{ "name": "x", "Setting": FAKE-VALUE }\n'

/** A manifest that parses. */
const GOOD = '{ "name": "scratch" }\n'

/** Writes `text` as the folder's package.json and commits it there. */
function commitManifest(params: { root: string; text: string }): void {
	const { root } = params
	writeFileSync(join(root, 'package.json'), params.text)
	git({ root, args: ['add', 'package.json'] })
	git({ root, args: ['commit', '-qm', 'chore: the manifest'] })
}

/**
 * Makes the lot's base a commit whose package.json is BROKEN while both trees hold a good one: broken on main, merged
 * into the lot's branch with a good file committed there, then a good one committed on main.
 */
function breakLotBase(params: { repository: string; worktree: string }): void {
	const { repository, worktree } = params
	commitManifest({ root: repository, text: BROKEN })
	git({ root: worktree, args: ['merge', '-q', '--no-edit', 'main'] })
	commitManifest({ root: worktree, text: GOOD })
	commitManifest({ root: repository, text: GOOD })
}

function forecastOverBrokenBase(): unknown {
	const workspace = createForecastWorkspace()
	const lot = startForecastLot({ workspace, feature: 'one' })
	// the lot's base branch is origin's main here
	commitOnMain({ workspace, files: { 'package.json': BROKEN } })
	git({ root: lot.worktree, args: ['merge', '-q', '--no-edit', 'origin/main'] })
	commitManifest({ root: lot.worktree, text: GOOD })
	commitOnMain({ workspace, files: { 'package.json': GOOD } })

	const forecast = runGateForecast({ cwd: lot.worktree })

	const text = forecast?.text.map((line) => line.replace(HASH, '<base>'))

	return { verdict: forecast?.verdict, text }
}

function verifyOverBrokenPattern(): unknown {
	const lot = lotWithStory([{ snapshot: 1 }, { edit: { [FIRST_EDITED_FILE]: SECOND_VERSION } }])
	const manifest = { name: 'scratch', dialecte: { referencePatterns: ['(FAKE-VALUE'] } }
	writeFileSync(join(lot.cwd, 'package.json'), `${JSON.stringify(manifest)}\n`)

	const answer = runLot({
		cwd: lot.cwd,
		argv: ['verify', lot.lotFolder, '--by', FIRST_VERIFIER, '--note', 'n'],
	})

	return { answer, verified: verifyTextOf(lot) !== undefined }
}

async function factOverBrokenManifest(): Promise<unknown> {
	const cwd = temporaryFolder('dialecte-error-text-fact-')
	writeFileSync(join(cwd, 'package.json'), BROKEN)
	const fact = wholeFactOf({
		draft: factDraft({
			source: 'schema',
			sources: [
				{ kind: 'schema', package: '@acme/absent', version: '1.0.0', definitionHash: 'sha256:aa' },
			],
		}),
	})

	const check = await factCheckOf({ environment: {}, cwd })
	const outcome = check({ fact })

	return { ...outcome, reason: outcome.reason?.replace(cwd, '<cwd>') }
}

function closeOverBrokenBase(): unknown {
	const lot = createClosableHandover({ index: '0001', tail: 'x', place: 'store' })
	breakLotBase({ repository: lot.workspace.repository, worktree: lot.worktree })
	writeHookRecord({ worktree: lot.worktree, head: lot.tip })

	const { exitCode, outcomes } = closing({ workspace: lot.workspace, names: [lot.handover] })
	const kept = (outcomes as Array<{ kept?: string }>).map((outcome) =>
		outcome.kept?.replace(HASH, '<base>'),
	)

	return { exitCode, kept, worktreeStays: existsSync(lot.worktree) }
}

describe('a verb that catches a parse fault', { timeout: HANDOVER_CASE_TIMEOUT }, () => {
	it.each<{ name: string; observe: () => unknown; expected: unknown }>([
		{
			name: "C1: a lot base whose package.json is not JSON, the gate's forecast → unknown, the commit's file",
			observe: forecastOverBrokenBase,
			expected: {
				verdict: 'unknown',
				text: [
					'forecast: unknown',
					'! the forecast could not run: <base>:package.json cannot be read: it is not JSON',
				],
			},
		},
		{
			name: 'C2: a reference pattern that does not compile, lot verify → exit 2, the setting and the entry, nothing written',
			observe: verifyOverBrokenPattern,
			expected: {
				answer: {
					exitCode: 2,
					output:
						'lot verify: --by not checked: dialecte.referencePatterns, entry #0 is not a valid regular expression: nothing written',
				},
				verified: false,
			},
		},
		{
			name: 'C3: package.json not JSON, a fact with a schema source → unverifiable, the kind',
			observe: factOverBrokenManifest,
			expected: {
				state: 'unverifiable',
				reason:
					'the dialectes installed in <cwd> could not be loaded (JSON syntax error): fix the install, then run again',
			},
		},
		{
			name: "C4: a lot base whose package.json is not JSON, lot close → kept, the commit's file, the worktree stays",
			observe: closeOverBrokenBase,
			expected: {
				exitCode: 1,
				kept: ['final record not kept: <base>:package.json cannot be read: it is not JSON'],
				worktreeStays: true,
			},
		},
	])('$name', async ({ observe, expected }) => {
		const observed = await observe()

		expect(observed).toEqual(expected)
	})
})
