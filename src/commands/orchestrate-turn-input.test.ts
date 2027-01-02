/** `orchestrate turn-input`: scratch repositories and stores, a fake host, the printed document whole. */
import { createHash } from 'node:crypto'
import { chmodSync, mkdirSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'

import { createBriefWorkspace, writeStoreLot } from '../../test/brief-workspace.ts'
import { replaceRecord } from '../../test/damaged-lot-workspace.ts'
import { storeOf } from '../../test/handover-store-scenario.ts'
import { writeQueueFile } from '../../test/person-queue-file.ts'
import {
	createScratchRepository,
	git,
	initializeRepository,
	temporaryFolder,
} from '../../test/scratch-repository.ts'
import { transitionOf } from '../../test/store-records.ts'
import { appendStoreList } from '../lib/store/store-list.ts'
import { lotStatusOf } from './lot-status.ts'
import { runOrchestrate } from './orchestrate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ChangeRequestChecks, HostAdapter } from '../lib/host/host.types.ts'

const NOW = new Date('2027-01-02T10:00:00Z')
const COMMIT_COUNT = 11
const FIRST_NUMBER = 7
const SECOND_NUMBER = 12

const RULES = 'Sign nothing unread.\n'
const FIRST_NOTE = 'Verdict: READY\n'
const SECOND_NOTE = '{ "schema": 1 }\n'

const TEXTS_TITLE =
	'7. texts handed over word for word, each ended only by the mark with its own hash'
const QUEUE_NOTE = 'What waits now is in "arrived". These are the entries of the queue.'

afterEach(() => {
	vi.unstubAllEnvs()
})

const CHECKS: Record<number, ChangeRequestChecks> = {
	[FIRST_NUMBER]: {
		head: 'abcdef0123456789',
		state: 'failing',
		failing: ['Check'],
		pending: ['Test'],
		checks: [],
	},
	[SECOND_NUMBER]: {
		head: '1234567890abcdef',
		state: 'none',
		failing: [],
		pending: [],
		checks: [],
	},
}

/** The folders each read of the host was asked for. */
function askedRoots() {
	return { listed: new Set<string>(), checks: new Set<string>(), queued: new Set<string>() }
}

/** A host holding two change requests, the first with the given title; none when no title is given. */
function hostWith(
	params: { title?: string; roots?: ReturnType<typeof askedRoots> } = {},
): HostAdapter {
	const listed =
		params.title === undefined
			? []
			: [
					{
						number: FIRST_NUMBER,
						url: 'https://host.test/pull/7',
						title: params.title,
						draft: true,
						head: 'abcdef0123456789',
						branch: 'feat/seven',
						base: 'main',
					},
					{
						number: SECOND_NUMBER,
						url: 'https://host.test/pull/12',
						title: 'feat: twelve',
						draft: false,
						head: '1234567890abcdef',
						branch: 'feat/twelve',
						base: 'main',
					},
				]
	const reads: Pick<HostAdapter, 'listOpenChangeRequests' | 'readChecks' | 'readQueued'> = {
		listOpenChangeRequests: ({ root }) => {
			params.roots?.listed.add(root)
			return listed
		},
		readChecks: ({ root, number }) => {
			params.roots?.checks.add(root)
			return CHECKS[number] as ChangeRequestChecks
		},
		readQueued: ({ root, number }) => {
			params.roots?.queued.add(root)
			return { queued: number === FIRST_NUMBER }
		},
	}
	return reads as HostAdapter
}

function hashOf(text: string): string {
	return createHash('sha256').update(text).digest('hex')
}

/** Every path below `root`, sorted: what a verb that writes nothing leaves as it was. */
function pathsBelow(root: string): string[] {
	return readdirSync(root, { recursive: true, encoding: 'utf8' }).sort()
}

function commit(params: { root: string; subject: string }): void {
	git({ root: params.root, args: ['commit', '-q', '--allow-empty', '-m', params.subject] })
}

/**
 * The base branch as last fetched is ahead of the local one, and the work tree is on a branch of its own with one
 * commit the base does not hold.
 */
function writeHistory(root: string): void {
	for (let index = 1; index < COMMIT_COUNT; index += 1)
		commit({ root, subject: `fix: number ${index}` })
	git({ root, args: ['checkout', '-q', '-b', 'fetched'] })
	commit({ root, subject: 'fix: only fetched' })
	git({ root, args: ['update-ref', 'refs/remotes/origin/main', 'HEAD'] })
	git({ root, args: ['checkout', '-q', '-b', 'feat/work', 'main'] })
	commit({ root, subject: 'wip: only the work tree' })
}

/** The repository's store: one open lot, one canceled, one committed and one whose identity does not read. */
function writeLots(workspace: ReturnType<typeof createBriefWorkspace>) {
	const repository = workspace.repository
	const scope = ['src/']
	const open = writeStoreLot({ workspace, name: '0848-cli-nine', scope, repository })
	writeStoreLot({
		workspace,
		name: '0849-cli-canceled',
		scope,
		repository,
		later: [transitionOf({ seq: 2, state: 'canceled' })],
	})
	writeStoreLot({
		workspace,
		name: '0850-cli-committed',
		scope,
		repository,
		registry: 'committed',
	})
	const damaged = writeStoreLot({ workspace, name: '0851-cli-damaged', scope, repository })
	replaceRecord({ folder: damaged, name: 'identity.json', text: '{' })
	return { open }
}

/** An open lot in the store of another repository, that store named in the scratch store list. */
function writeOtherStoreLot(workspace: ReturnType<typeof createBriefWorkspace>): void {
	const repository = initializeRepository({ root: join(workspace.workspace, 'other') })
	const registry = storeOf(repository)
	const store = join(registry, '..', 'dialecte-lots')
	writeStoreLot({
		workspace: { ...workspace, repository, registry, store },
		name: '0852-cli-elsewhere',
		scope: ['src/'],
		repository,
	})
	appendStoreList({ store, listPath: workspace.storeList })
}

/** The open lot's line, its values as the lot's one reader gives them. */
function openLotLineOf(lotFolder: string): string {
	const status = lotStatusOf({ lotFolder })
	return `- 0848-cli-nine · ${status?.state} · work tree "${status?.worktree}" · next "${status?.next}"`
}

/** One line of every kind of the queue, and one line that cannot be read. */
function writeQueue(repository: string): string {
	const entry = { driver: 'driver-a', kind: 'line', state: 'open' } as const
	return writeQueueFile({
		lines: [
			{ ...entry, lot: '0848', text: 'dialecte lot approve 0848', time: '2027-01-01T08:00:00Z' },
			{
				...entry,
				lot: '0849',
				text: `cd ${repository} && dialecte lot land 0849 && dialecte lot close 0849`,
				time: '2027-01-01T09:00:00Z',
			},
			{
				...entry,
				lot: null,
				text: `cd ${repository} && dialecte lot land 0850`,
				time: '2027-01-01T10:00:00Z',
			},
			{
				...entry,
				lot: null,
				kind: 'question',
				text: 'merge today?',
				time: '2027-01-01T11:00:00Z',
			},
			'not json',
		],
	})
}

describe('orchestrate turn-input, the document', () => {
	it.each([
		{
			title: 'plain texts',
			changeRequestTitle: 'feat: seven',
			shownTitle: '"feat: seven"',
			arrived: '0848 is ready to land.\n',
			shownArrived: ['0848 is ready to land.'],
		},
		{
			title: 'a title and a handed text with line breaks and U+2028',
			changeRequestTitle: 'feat: a\nsign\u2028b',
			shownTitle: String.raw`"feat: a\nsign\u{2028}b"`,
			arrived: 'first\nsecond\u2028third\r\n\tfourth\n',
			shownArrived: ['first', String.raw`second\u{2028}third\u{d}`, String.raw`\u{9}fourth`],
		},
	])(
		"$title -> every part from its reader, this repository's open lot alone with the damaged one, each hash of its file, nothing written",
		({ changeRequestTitle, shownTitle, arrived, shownArrived }) => {
			const workspace = createBriefWorkspace()
			const repository = realpathSync(workspace.repository)
			writeHistory(repository)
			const { open } = writeLots(workspace)
			writeOtherStoreLot(workspace)
			const roots = askedRoots()
			const files = join(dirname(workspace.workspace), 'handed')
			mkdirSync(files)
			writeFileSync(join(files, 'arrived.md'), arrived)
			writeFileSync(join(files, 'rules.md'), RULES)
			writeFileSync(join(files, 'verdict.md'), FIRST_NOTE)
			writeFileSync(join(files, 'brief.json'), SECOND_NOTE)
			const queue = writeQueue(repository)
			const head = git({ root: repository, args: ['rev-parse', 'HEAD'] }).trim()
			const commits = git({ root: repository, args: ['log', '-10', '--format=%h %s', 'fetched'] })
				.trim()
				.split('\n')
			const before = pathsBelow(dirname(workspace.workspace))

			const answer = runOrchestrate({
				cwd: files,
				argv: [
					'turn-input',
					'--notes',
					'verdict.md',
					'--rules',
					'rules.md',
					'--role',
					'orchestrator',
					'--arrived',
					'arrived.md',
					'--notes',
					'brief.json',
					'--queue',
					relative(files, queue),
					'--repository',
					repository,
				],
				environment: {},
				home: '/home-none',
				host: hostWith({ title: changeRequestTitle, roots }),
				now: NOW,
				machine: { loadAverage: 2.5 },
			})

			const expected = [
				'1. turn',
				'role: orchestrator',
				'time: 2027-01-02T10:00:00.000Z',
				`repository: ${repository}`,
				`head: ${head}`,
				'',
				'2. open change requests',
				`- #7 ${shownTitle} · branch "feat/seven" into "main" · head abcdef0123456789 · draft · queued · checks failing · failing "Check" · pending "Test"`,
				'- #12 "feat: twelve" · branch "feat/twelve" into "main" · head 1234567890abcdef · checks none',
				'',
				'3. newest commits of the base branch as last fetched',
				...commits.map((subject) => `- "${subject}"`),
				'',
				'4. open lots',
				openLotLineOf(open),
				'- 0851-cli-damaged · damaged: its records cannot be read',
				'',
				'5. waiting for the person',
				QUEUE_NOTE,
				'- line for "0848" since 2027-01-01T08:00:00Z: "dialecte lot approve 0848" · form not read: "the line does not start with cd <absolute path> &&"',
				`- line for "0849" since 2027-01-01T09:00:00Z: "cd ${repository} && dialecte lot land 0849 && dialecte lot close 0849" · refused: "more than one command"`,
				`- line for the lane since 2027-01-01T10:00:00Z: "cd ${repository} && dialecte lot land 0850" · unchecked: "not an approve line"`,
				'- question for the lane since 2027-01-01T11:00:00Z: "merge today?"',
				'entries of the queue that cannot be read: 1',
				'',
				'6. this machine',
				'load: 2.5',
				'free disk: 1024.0 GB',
				'',
				TEXTS_TITLE,
				`<<< arrived "arrived.md" sha256 ${hashOf(arrived)}`,
				...shownArrived,
				`>>> end of arrived sha256 ${hashOf(arrived)}`,
				`<<< rules "rules.md" sha256 ${hashOf(RULES)}`,
				'Sign nothing unread.',
				`>>> end of rules sha256 ${hashOf(RULES)}`,
				`<<< notes "verdict.md" sha256 ${hashOf(FIRST_NOTE)}`,
				'Verdict: READY',
				`>>> end of notes sha256 ${hashOf(FIRST_NOTE)}`,
				`<<< notes "brief.json" sha256 ${hashOf(SECOND_NOTE)}`,
				'{ "schema": 1 }',
				`>>> end of notes sha256 ${hashOf(SECOND_NOTE)}`,
			].join('\n')
			expect({ answer, roots, paths: pathsBelow(dirname(workspace.workspace)) }).toEqual({
				answer: { exitCode: 0, output: expected },
				roots: {
					listed: new Set([repository]),
					checks: new Set([repository]),
					queued: new Set([repository]),
				},
				paths: before,
			})
		},
	)

	it('no --repository, --queue or --notes, nothing open -> the current folder, each part says so', () => {
		const repository = realpathSync(createScratchRepository())
		const files = temporaryFolder('dialecte-turn-input-')
		writeFileSync(join(files, 'arrived.md'), 'nothing new\n')
		writeFileSync(join(files, 'rules.md'), RULES)
		const head = git({ root: repository, args: ['rev-parse', 'HEAD'] }).trim()
		const subject = git({ root: repository, args: ['log', '-1', '--format=%h %s'] }).trim()

		const answer = runOrchestrate({
			cwd: repository,
			argv: [
				'turn-input',
				'--role',
				'steward',
				'--rules',
				join(files, 'rules.md'),
				'--arrived',
				join(files, 'arrived.md'),
			],
			environment: {},
			home: '/home-none',
			host: hostWith(),
			now: NOW,
			machine: { loadAverage: 0 },
		})

		expect(answer).toEqual({
			exitCode: 0,
			output: [
				'1. turn',
				'role: steward',
				'time: 2027-01-02T10:00:00.000Z',
				`repository: ${repository}`,
				`head: ${head}`,
				'',
				'2. open change requests',
				'no open change request',
				'',
				'3. newest commits of the base branch as last fetched',
				`- "${subject}"`,
				'',
				'4. open lots',
				'no open lot',
				'',
				'5. waiting for the person',
				'no queue given',
				'',
				'6. this machine',
				'load: 0.0',
				'free disk: 1024.0 GB',
				'',
				TEXTS_TITLE,
				`<<< arrived "arrived.md" sha256 ${hashOf('nothing new\n')}`,
				'nothing new',
				`>>> end of arrived sha256 ${hashOf('nothing new\n')}`,
				`<<< rules "rules.md" sha256 ${hashOf(RULES)}`,
				'Sign nothing unread.',
				`>>> end of rules sha256 ${hashOf(RULES)}`,
			].join('\n'),
		})
	})
})

/** The turn of the steward over `--repository`, with the two texts it needs and nothing else handed. */
function stewardTurn(params: { repository: string; host: HostAdapter }) {
	const files = temporaryFolder('dialecte-turn-input-')
	writeFileSync(join(files, 'arrived.md'), 'nothing new\n')
	writeFileSync(join(files, 'rules.md'), RULES)
	return runOrchestrate({
		cwd: files,
		argv: [
			'turn-input',
			'--role',
			'steward',
			'--rules',
			'rules.md',
			'--arrived',
			'arrived.md',
			'--repository',
			params.repository,
		],
		environment: {},
		home: '/home-none',
		host: params.host,
		now: NOW,
		machine: { loadAverage: 0 },
	})
}

/** The document of `stewardTurn` with no open change request and no queue. */
function stewardDocument(params: {
	repository: string
	commits: readonly string[]
	lots: string
}): string {
	return [
		'1. turn',
		'role: steward',
		'time: 2027-01-02T10:00:00.000Z',
		`repository: ${params.repository}`,
		`head: ${git({ root: params.repository, args: ['rev-parse', 'HEAD'] }).trim()}`,
		'',
		'2. open change requests',
		'no open change request',
		'',
		'3. newest commits of the base branch as last fetched',
		...params.commits.map((subject) => `- "${subject}"`),
		'',
		'4. open lots',
		params.lots,
		'',
		'5. waiting for the person',
		'no queue given',
		'',
		'6. this machine',
		'load: 0.0',
		'free disk: 1024.0 GB',
		'',
		TEXTS_TITLE,
		`<<< arrived "arrived.md" sha256 ${hashOf('nothing new\n')}`,
		'nothing new',
		`>>> end of arrived sha256 ${hashOf('nothing new\n')}`,
		`<<< rules "rules.md" sha256 ${hashOf(RULES)}`,
		'Sign nothing unread.',
		`>>> end of rules sha256 ${hashOf(RULES)}`,
	].join('\n')
}

/** The hashes and subjects of `ref`, newest first, whatever the repository says of signatures. */
function subjectsOf(params: { root: string; ref: string }): string[] {
	const args = ['log', '--no-show-signature', '--format=%h %s', params.ref]
	return git({ root: params.root, args }).trim().split('\n')
}

/** Puts a commit holding a signature header on the branch checked out, written as an object of its own. */
function commitSigned(params: { root: string; subject: string }): void {
	const { root } = params
	const person = 'Scratch <scratch@example.com> 1700000000 +0000'
	const object = [
		`tree ${git({ root, args: ['rev-parse', 'HEAD^{tree}'] }).trim()}`,
		`parent ${git({ root, args: ['rev-parse', 'HEAD'] }).trim()}`,
		`author ${person}`,
		`committer ${person}`,
		'gpgsig -----BEGIN PGP SIGNATURE-----',
		' ',
		' c2lnbmVk',
		' -----END PGP SIGNATURE-----',
		'',
		`${params.subject}\n`,
	].join('\n')
	const file = join(temporaryFolder('dialecte-signed-'), 'commit')
	writeFileSync(file, object)
	const id = git({ root, args: ['hash-object', '-t', 'commit', '-w', file] }).trim()
	git({ root, args: ['update-ref', 'HEAD', id] })
}

describe('orchestrate turn-input, the repository it reads', () => {
	it('--repository a subfolder of a repository whose base branch is configured -> the view of the whole repository', () => {
		const workspace = createBriefWorkspace()
		const repository = realpathSync(workspace.repository)
		const manifest = JSON.stringify({ dialecte: { baseBranch: 'develop' } })
		writeFileSync(join(repository, 'package.json'), manifest)
		git({ root: repository, args: ['add', 'package.json'] })
		commit({ root: repository, subject: 'chore: name the base branch' })
		git({ root: repository, args: ['checkout', '-q', '-b', 'develop'] })
		commit({ root: repository, subject: 'fix: only on develop' })
		git({ root: repository, args: ['checkout', '-q', 'main'] })
		const open = writeStoreLot({
			workspace,
			name: '0848-cli-nine',
			scope: ['src/'],
			repository,
		})
		const subfolder = join(repository, 'docs')
		mkdirSync(subfolder, { recursive: true })
		const roots = askedRoots()

		const answer = stewardTurn({ repository: subfolder, host: hostWith({ roots }) })

		expect({ answer, listed: roots.listed }).toEqual({
			answer: {
				exitCode: 0,
				output: stewardDocument({
					repository,
					commits: subjectsOf({ root: repository, ref: 'develop' }),
					lots: openLotLineOf(open),
				}),
			},
			listed: new Set([repository]),
		})
	})

	it('log.showSignature set and a signed commit on the base -> part 3 lists the commits alone', () => {
		const repository = realpathSync(createScratchRepository())
		commitSigned({ root: repository, subject: 'feat: signed' })
		const verifier = join(temporaryFolder('dialecte-verifier-'), 'verifier')
		writeFileSync(verifier, '#!/bin/sh\necho "gpg: no public key" >&2\nexit 1\n')
		chmodSync(verifier, 0o755)
		git({ root: repository, args: ['config', 'gpg.program', verifier] })
		git({ root: repository, args: ['config', 'log.showSignature', 'true'] })

		const answer = stewardTurn({ repository, host: hostWith() })

		expect(answer).toEqual({
			exitCode: 0,
			output: stewardDocument({
				repository,
				commits: subjectsOf({ root: repository, ref: 'main' }),
				lots: 'no open lot',
			}),
		})
	})
})
