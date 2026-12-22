/**
 * `dialecte lot land <id>`: a lot commit whose trailer, author or committer names a host signature, or whose message
 * holds a forbidden word, is refused before anything is pushed, rebased or opened.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createBriefWorkspace, writeStoreLot } from '../../test/brief-workspace.ts'
import { FIXTURE_TEMPLATE_PATH } from '../../test/change-request-template.constants.ts'
import { recordingHost } from '../../test/land-lot.ts'
import { FORBIDDEN_WORD } from '../../test/lot-describe.constants.ts'
import { cliTemplate } from '../../test/lot-describe.ts'
import { cloneRepository, git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { failureRunOf, gatePartOf, testsFileText } from '../../test/tests-record-file.ts'
import { hashStateTree } from '../lib/gate-records/state-hash.ts'
import { VENDOR_HOSTS } from '../lib/models/model-tiers.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runLotLand } from './lot-land.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { VendorHost } from '../lib/models/model-tiers.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** Stands for a signature while the host table holds none: the case still runs, and fails on its assertion. */
const MISSING_SIGNATURE = 'no signature in the host table'

const LOT = '0001-repo-x'

/** The author and committer of a commit that names no host. */
const PERSON = { name: 'Lot Person', mail: 'lot@example.test' }

/** The first signature of the first host, from the host table. */
function firstSignature(): string {
	const [host] = VENDOR_HOSTS
	const signatures = host
		? ((host as VendorHost & { signatures?: readonly string[] }).signatures ?? [])
		: []
	return signatures[0] ?? MISSING_SIGNATURE
}

/** The identity a signature names: a mail address as the mail, a domain as the mail's domain, else the name. */
function identityNaming(signature: string): { name: string; mail: string } {
	if (signature.includes('@')) return { name: 'Lot Helper', mail: signature }
	if (/^\S+\.[a-z]{2,}$/i.test(signature))
		return { name: 'Lot Helper', mail: `helper@${signature}` }
	return { name: signature, mail: 'helper@example.test' }
}

function shownIdentity(identity: { name: string; mail: string }): string {
	return `${identity.name} <${identity.mail}>`
}

/** How the lot's one commit is made: its message, its author, its committer. */
type LotCommit = {
	message: string
	author: { name: string; mail: string }
	committer: { name: string; mail: string }
}

/** What a landable lot holds beyond its one commit. */
type LotSetup = {
	commit: LotCommit
	/** Main holds a commit authored by a host signature before the lot is cut from it. */
	hostCommitBeforeBase?: boolean
	/** The lot's commit also adds `docs/out.md`, outside its scope (`src/`). */
	outsideScope?: boolean
	/** The lot's `tests.json` holds a failing test of its committed tree. */
	failingTests?: boolean
}

/**
 * A store lot `0001-repo-x` of a contributor package whose machine forbids `FORBIDDEN_WORD`, its worktree holding one
 * commit on `feat/x` made as the setup says, the repository pushed to a bare origin whose main then moves on (another
 * clone pushes a commit), so a landing that rebased would move the lot's HEAD.
 */
function landableLot(setup: LotSetup) {
	const { commit } = setup
	const workspace = createBriefWorkspace()
	vi.stubEnv('XDG_CONFIG_HOME', temporaryFolder('dialecte-config-'))
	writeFiles({
		root: workspace.repository,
		files: {
			[FIXTURE_TEMPLATE_PATH]: cliTemplate(),
			'package.json': `${JSON.stringify({ name: 'x', dialecte: { profile: 'contributor' } })}\n`,
		},
	})
	git({ root: workspace.repository, args: ['add', '-A'] })
	git({ root: workspace.repository, args: ['commit', '-qm', 'chore: the template'] })
	if (setup.hostCommitBeforeBase) {
		writeFiles({ root: workspace.repository, files: { 'src/before.ts': 'export {}\n' } })
		git({ root: workspace.repository, args: ['add', '-A'] })
		git({
			root: workspace.repository,
			args: [
				'commit',
				'-q',
				'--author',
				shownIdentity(identityNaming(firstSignature())),
				'-m',
				'chore: before the lot',
			],
		})
	}
	git({
		root: workspace.repository,
		args: ['config', 'dialecte.forbiddenWords', FORBIDDEN_WORD],
	})
	const origin = join(workspace.workspace, 'origin.git')
	git({ root: workspace.workspace, args: ['init', '-q', '--bare', '-b', 'main', origin] })
	git({ root: workspace.repository, args: ['remote', 'add', 'origin', origin] })
	git({ root: workspace.repository, args: ['push', '-q', '-u', 'origin', 'main'] })
	const worktree = join(workspace.workspace, '.worktrees', LOT)
	git({
		root: workspace.repository,
		args: ['worktree', 'add', '-q', '-b', 'feat/x', worktree, 'main'],
	})
	const main = git({ root: workspace.repository, args: ['rev-parse', 'main'] }).trim()
	writeFiles({
		root: worktree,
		files: {
			'src/x.ts': 'export const x = 1\n',
			...(setup.outsideScope && { 'docs/out.md': 'out\n' }),
		},
	})
	git({ root: worktree, args: ['add', '-A'] })
	git({
		root: worktree,
		args: [
			'-c',
			`user.name=${commit.committer.name}`,
			'-c',
			`user.email=${commit.committer.mail}`,
			'commit',
			'-q',
			'--author',
			shownIdentity(commit.author),
			'-m',
			commit.message,
		],
	})
	const lotFolder = writeStoreLot({
		workspace,
		name: LOT,
		scope: ['src/'],
		branch: 'feat/x',
		repository: workspace.repository,
		worktree,
		base: { ref: 'main', commit: main },
	})
	const sha = git({ root: worktree, args: ['rev-parse', 'HEAD'] }).trim()
	if (setup.failingTests) writeFailingTests({ lotFolder, worktree, head: sha })
	moveOriginMain(origin)
	return { workspace, worktree, sha }
}

/** Another clone of origin pushes a commit to its main: origin's main is ahead of the lot's base. */
function moveOriginMain(origin: string): void {
	const other = cloneRepository({
		origin,
		into: join(temporaryFolder('dialecte-land-origin-'), 'other'),
	})
	writeFiles({ root: other, files: { 'docs/other.md': 'other\n' } })
	git({ root: other, args: ['add', '-A'] })
	git({ root: other, args: ['commit', '-qm', 'docs: other'] })
	git({ root: other, args: ['push', '-q', 'origin', 'main'] })
}

/** The lot's `tests.json`: a gate part of its committed tree holding a failure of `src/x.ts`. */
function writeFailingTests(params: { lotFolder: string; worktree: string; head: string }): void {
	const stateHash = hashStateTree(
		git({ root: params.worktree, args: ['rev-parse', 'HEAD^{tree}'] }).trim(),
	)
	const at = '2026-11-24T10:00:00.000Z'
	writeFileSync(
		join(params.lotFolder, STORE_FILES.tests),
		testsFileText({
			gate: gatePartOf({
				mode: 'fast',
				at,
				head: params.head,
				stateHash,
				tests: { passed: 3, failed: 1, skipped: 0, total: 4 },
				failures: [
					failureRunOf({
						key: 'src/x.ts',
						cases: ['src/x.ts > x > answers one'],
						mode: 'fast',
						head: params.head,
						stateHash,
						at,
					}),
				],
			}),
		}),
	)
}

/** The landing of the lot from its worktree, then what the host was asked, what origin holds and the lot's HEAD. */
function landedFrom(lot: { workspace: { repository: string }; worktree: string }) {
	const { host, calls } = recordingHost()
	const landed = runLotLand({ cwd: lot.worktree, argv: [LOT], host })
	return {
		landed,
		opened: calls.filter((call) => call.startsWith('open ')),
		pushed: git({
			root: lot.workspace.repository,
			args: ['ls-remote', '--heads', 'origin', 'feat/x'],
		}).trim(),
		head: git({ root: lot.worktree, args: ['rev-parse', 'HEAD'] }).trim(),
	}
}

function escapedForPattern(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** The refusal line of a commit whose `field` names a host or a forbidden word, its sha given whole or shortened. */
function refusalPattern(params: { sha: string; field: string; value: string }): RegExp {
	return new RegExp(
		`^lot land: commit ${params.sha.slice(0, 7)}[0-9a-f]{0,33} ${escapedForPattern(params.field)} names a coding-agent host or a forbidden word: ${escapedForPattern(params.value)}; reword it \\(git commit --amend for the last commit, --reset-author for its author; an older commit through a rebase of the lot's commits\\) and land again$`,
	)
}

const SUBJECT = 'feat(x): x answers one'

describe('dialecte lot land: the messages of the lot', { timeout: STORE_CASE_TIMEOUT }, () => {
	const testCases: Record<
		string,
		{
			commit: () => LotCommit
			hostCommitBeforeBase?: boolean
			field: string
			value: (signature: string) => string
		}
	> = {
		'a commit whose Co-authored-by trailer names a host signature → refused naming the commit and trailer, exit 1, nothing pushed, no change request':
			{
				commit: () => ({
					message: `${SUBJECT}\n\nThe change itself.\n\nCo-authored-by: ${shownIdentity(identityNaming(firstSignature()))}\n`,
					author: PERSON,
					committer: PERSON,
				}),
				field: 'trailer Co-authored-by',
				value: (signature) => shownIdentity(identityNaming(signature)),
			},
		'a commit authored by a host signature → refused naming the author, exit 1, nothing pushed, no change request':
			{
				commit: () => ({
					message: SUBJECT,
					author: identityNaming(firstSignature()),
					committer: PERSON,
				}),
				field: 'author',
				value: (signature) => shownIdentity(identityNaming(signature)),
			},
		'a commit committed by a host signature → refused naming the committer, exit 1, nothing pushed, no change request':
			{
				commit: () => ({
					message: SUBJECT,
					author: PERSON,
					committer: identityNaming(firstSignature()),
				}),
				field: 'committer',
				value: (signature) => shownIdentity(identityNaming(signature)),
			},
		'a host-signed commit before the lot base and a lot commit authored by a host signature → refused naming the lot commit only: the range is the lot base..HEAD':
			{
				commit: () => ({
					message: SUBJECT,
					author: identityNaming(firstSignature()),
					committer: PERSON,
				}),
				hostCommitBeforeBase: true,
				field: 'author',
				value: (signature) => shownIdentity(identityNaming(signature)),
			},
		'a commit whose message holds a forbidden word → refused naming its line, exit 1, nothing pushed, no change request':
			{
				commit: () => ({
					message: `${SUBJECT}\n\nThe ${FORBIDDEN_WORD} note.\n`,
					author: PERSON,
					committer: PERSON,
				}),
				field: 'message line 3',
				value: () => '(private)',
			},
	}

	for (const [title, testCase] of Object.entries(testCases))
		it(title, () => {
			const lot = landableLot({
				commit: testCase.commit(),
				...(testCase.hostCommitBeforeBase && { hostCommitBeforeBase: true }),
			})

			expect(landedFrom(lot)).toEqual({
				landed: {
					exitCode: 1,
					output: expect.stringMatching(
						refusalPattern({
							sha: lot.sha,
							field: testCase.field,
							value: testCase.value(firstSignature()),
						}),
					),
				},
				opened: [],
				pushed: '',
				head: lot.sha,
			})
		})

	it('a lot commit authored by a host signature → behind a scope violation the scope refusal comes first; with a failing tests record instead, the commit refusal comes first: nothing pushed either way', () => {
		const commit = { message: SUBJECT, author: identityNaming(firstSignature()), committer: PERSON }
		const outside = landableLot({ commit, outsideScope: true })
		const failing = landableLot({ commit, failingTests: true })

		expect({ outside: landedFrom(outside), failing: landedFrom(failing) }).toEqual({
			outside: {
				landed: {
					exitCode: 1,
					output: expect.stringMatching(
						new RegExp(
							`^(?![\\s\\S]*names a coding-agent host)[\\s\\S]*1 path\\(s\\) outside lot ${LOT}'s scope: docs/out\\.md`,
						),
					),
				},
				opened: [],
				pushed: '',
				head: outside.sha,
			},
			failing: {
				landed: {
					exitCode: 1,
					output: expect.stringMatching(
						refusalPattern({
							sha: failing.sha,
							field: 'author',
							value: shownIdentity(identityNaming(firstSignature())),
						}),
					),
				},
				opened: [],
				pushed: '',
				head: failing.sha,
			},
		})
	})
})
