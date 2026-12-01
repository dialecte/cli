/**
 * `dialecte rules` in a lot's worktree reads the lot's commits (its base..HEAD): a host signature as an author is a
 * commit-identity error; a commit before the lot base, or any commit outside a lot, is never read.
 */
import { createBriefWorkspace, writeStoreLot } from '../../test/brief-workspace.ts'
import { addWorktreeFolder, linkLot } from '../../test/lot-stores.ts'
import { git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { VENDOR_HOSTS } from '../lib/models/model-tiers.constants.ts'
import { runRules } from './rules.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { VendorHost } from '../lib/models/model-tiers.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** Stands for a signature while the host table holds none: the case still runs, and fails on its assertion. */
const MISSING_SIGNATURE = 'no signature in the host table'

const LOT_NAME = '0084-repo-widget'

/** The first signature of the first host, from the host table. */
function firstSignature(): string {
	const [host] = VENDOR_HOSTS
	const signatures = host
		? ((host as VendorHost & { signatures?: readonly string[] }).signatures ?? [])
		: []
	return signatures[0] ?? MISSING_SIGNATURE
}

/** The author a signature names, as `git commit --author` takes it and a fault shows it. */
function authorNaming(signature: string): string {
	if (signature.includes('@')) return `Lot Helper <${signature}>`
	if (/^\S+\.[a-z]{2,}$/i.test(signature)) return `Lot Helper <helper@${signature}>`
	return `${signature} <helper@example.test>`
}

/** Writes `file`, commits it alone authored by `author`; the commit's short sha. */
function commitAuthored(params: { root: string; file: string; author: string }): string {
	const { root, file } = params
	writeFiles({ root, files: { [file]: 'export {}\n' } })
	git({ root, args: ['add', '--', file] })
	git({ root, args: ['commit', '-q', '--author', params.author, '-m', `chore: ${file}`] })
	return git({ root, args: ['rev-parse', '--short', 'HEAD'] }).trim()
}

/**
 * A repository whose main holds a commit authored by a host signature, then a worktree cut from main on its own
 * branch holding one more such commit; with `linked`, the worktree is a store lot's (its base: main at the cut). The
 * worktree, and the short shas of the commit before the base and of the lot's commit.
 */
function worktreeWithHostCommits(params: { linked: boolean }) {
	const workspace = createBriefWorkspace()
	writeFiles({
		root: workspace.repository,
		files: { 'package.json': `${JSON.stringify({ name: 'demo' })}\n` },
	})
	git({ root: workspace.repository, args: ['add', '-A'] })
	git({ root: workspace.repository, args: ['commit', '-q', '-m', 'chore: package'] })
	const author = authorNaming(firstSignature())
	const beforeBase = commitAuthored({
		root: workspace.repository,
		file: 'src/widget/before-base.ts',
		author,
	})
	const main = git({ root: workspace.repository, args: ['rev-parse', 'main'] }).trim()
	const root = addWorktreeFolder({ workspace, folderName: LOT_NAME })
	const inLot = commitAuthored({ root, file: 'src/widget/in-lot.ts', author })
	if (params.linked) {
		const lotFolder = writeStoreLot({
			workspace,
			name: LOT_NAME,
			scope: ['src/'],
			base: { ref: 'main', commit: main },
		})
		linkLot({ worktree: root, lotFolder })
	}
	return { root, beforeBase, inLot }
}

/** A finding as `rules --json` prints it, its rule read as any name (a rule this test pins may be new). */
type PrintedFinding = { rule: string; file: string; severity: string; message: string }

/** The commit-identity findings of a `rules --json` output. */
function commitIdentityFindingsOf(output: string): PrintedFinding[] {
	const parsed = JSON.parse(output) as { findings: PrintedFinding[] }
	return parsed.findings.filter((finding) => finding.rule === 'commit-identity')
}

/** The machine of the run: a config folder of its own, so no forbidden-words file of the person is read. */
function machineOf(): Record<string, string> {
	return { XDG_CONFIG_HOME: temporaryFolder('dialecte-config-') }
}

function escapedForPattern(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

describe('dialecte rules: the commits of a lot', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('a lot commit authored by a host signature, another before the lot base → one commit-identity error, on the lot commit only, naming the author and its value; the same commits with no lot link → none read', () => {
		const inLot = worktreeWithHostCommits({ linked: true })
		const outside = worktreeWithHostCommits({ linked: false })

		expect({
			inLot: commitIdentityFindingsOf(
				runRules({ cwd: inLot.root, argv: ['--json'], environment: machineOf() }).output,
			),
			outside: commitIdentityFindingsOf(
				runRules({ cwd: outside.root, argv: ['--json'], environment: machineOf() }).output,
			),
		}).toEqual({
			inLot: [
				expect.objectContaining({
					rule: 'commit-identity',
					file: inLot.inLot,
					severity: 'error',
					message: expect.stringMatching(
						new RegExp(`author.*${escapedForPattern(authorNaming(firstSignature()))}`),
					),
				}),
			],
			outside: [],
		})
	})
})
