/** `orchestrate gather`: a fake host, scratch repositories, no real `gh`. */
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createScratchRepository, git, temporaryFolder } from '../../test/scratch-repository.ts'
import { runOrchestrate } from './orchestrate.ts'

import { describe, expect, it } from 'vitest'

import type {
	ChangeRequestChecks,
	CheckRead,
	HostAdapter,
	ListedChangeRequest,
} from '../lib/host/host.types.ts'
import type { RunOrchestrateParams } from './orchestrate.types.ts'

/** A scratch repository with `origin` as its origin (none when absent). */
function repositoryWith(origin?: string): string {
	const root = createScratchRepository()
	if (origin !== undefined) git({ root, args: ['remote', 'add', 'origin', origin] })
	return root
}

const GITHUB_ORIGIN = 'https://github.com/example/repo.git'

type Entry = {
	number: number
	title: string
	head: string
	draft?: boolean
	queued?: boolean
	checks?: [string, CheckRead['outcome']][]
}

function listedOf(entry: Entry): ListedChangeRequest {
	return {
		number: entry.number,
		url: `https://github.com/example/repo/pull/${entry.number}`,
		title: entry.title,
		draft: entry.draft ?? false,
		head: entry.head,
		branch: `feat/${entry.number}`,
		base: 'main',
	}
}

function checksOf(entry: Entry): ChangeRequestChecks {
	const checks = (entry.checks ?? []).map(([name, outcome]) => ({ name, outcome }))
	function namesOf(outcome: CheckRead['outcome']): string[] {
		return checks.filter((check) => check.outcome === outcome).map((check) => check.name)
	}
	const failing = namesOf('failing')
	const pending = namesOf('pending')
	const state = failing.length
		? 'failing'
		: pending.length
			? 'pending'
			: checks.length
				? 'green'
				: 'none'
	return { head: entry.head, state, failing, pending, checks }
}

type Read = 'list' | 'checks' | 'queued'

/** A host holding `entries`, recording the root of each list read; the read named `refused` answers its refusal. */
function fakeHost(params: { entries?: Entry[]; refused?: Read } = {}) {
	const entries = params.entries ?? []
	const listedRoots: string[] = []
	function entryOf(number: number): Entry {
		return entries.find((entry) => entry.number === number) as Entry
	}
	const refusal = { refusal: `gh: the ${params.refused} read refused` }
	const reads: Pick<HostAdapter, 'listOpenChangeRequests' | 'readChecks' | 'readQueued'> = {
		listOpenChangeRequests: ({ root }) => {
			listedRoots.push(root)
			return params.refused === 'list' ? refusal : entries.map(listedOf)
		},
		readChecks: ({ number }) => (params.refused === 'checks' ? refusal : checksOf(entryOf(number))),
		readQueued: ({ number }) =>
			params.refused === 'queued' ? refusal : { queued: entryOf(number).queued ?? false },
	}
	return { host: reads as HostAdapter, listedRoots }
}

/** What `orchestrate gather <argv>` answers from `cwd`, or `{ threw }` so a throw is an assertion failure. */
function gatherFrom(params: {
	cwd: string
	argv?: string[]
	host?: HostAdapter
	environment?: RunOrchestrateParams['environment']
}): unknown {
	try {
		return runOrchestrate({
			cwd: params.cwd,
			argv: ['gather', ...(params.argv ?? [])],
			environment: params.environment ?? {},
			home: '/home-none',
			host: params.host,
		})
	} catch (error) {
		return { threw: error instanceof Error ? error.message : String(error) }
	}
}

const ONE: Entry = { number: 7, title: 'feat: one', head: 'abcdef0123456789' }

describe('orchestrate gather, the text', () => {
	it.each<{ label: string; entry: Partial<Entry>; line: string }>([
		{ label: 'no check', entry: {}, line: '#7 feat: one · abcdef0 · checks none' },
		{
			label: 'every check passed, a draft',
			entry: { draft: true, checks: [['Check', 'passed']] },
			line: '#7 feat: one · abcdef0 · draft · checks green',
		},
		{
			label: 'queued with a check pending',
			entry: {
				queued: true,
				checks: [
					['Check', 'passed'],
					['Test shard 1', 'pending'],
				],
			},
			line: '#7 feat: one · abcdef0 · queued · checks pending: Test shard 1',
		},
		{
			label: 'a draft also queued, draft named first',
			entry: { draft: true, queued: true },
			line: '#7 feat: one · abcdef0 · draft · queued · checks none',
		},
		{
			label: 'failing and pending checks, the failing ones named',
			entry: {
				checks: [
					['Check (node 24)', 'failing'],
					['Build', 'pending'],
					['Test shard 2', 'failing'],
				],
			},
			line: '#7 feat: one · abcdef0 · checks failing: Check (node 24), Test shard 2',
		},
		{
			label: 'a title with a direction override, escaped',
			entry: { title: 'a\u{202e}b' },
			line: '#7 a\\u{202e}b · abcdef0 · checks none',
		},
	])('$label → its line, exit 0', ({ entry, line }) => {
		const { host } = fakeHost({ entries: [{ ...ONE, ...entry }] })

		expect(gatherFrom({ cwd: repositoryWith(GITHUB_ORIGIN), host })).toEqual({
			exitCode: 0,
			output: line,
		})
	})

	it('two open → one line each, in the gather’s order, the title whole', () => {
		const title = `feat: ${'long '.repeat(30)}end`
		const { host } = fakeHost({ entries: [ONE, { number: 12, title, head: '1234567890' }] })

		expect(gatherFrom({ cwd: repositoryWith(GITHUB_ORIGIN), host })).toEqual({
			exitCode: 0,
			output: `#7 feat: one · abcdef0 · checks none\n#12 ${title} · 1234567 · checks none`,
		})
	})

	it.each([
		{ label: 'a github origin', origin: GITHUB_ORIGIN, output: 'no open pull requests' },
		{ label: 'no origin', origin: undefined, output: 'no open change requests' },
	])('none open, $label → $output', ({ origin, output }) => {
		const { host } = fakeHost()

		expect(gatherFrom({ cwd: repositoryWith(origin), host })).toEqual({ exitCode: 0, output })
	})

	it('none open, --repository a github one from a folder with no origin → the nouns of the repository read', () => {
		const repository = repositoryWith(GITHUB_ORIGIN)
		const { host } = fakeHost()

		expect(gatherFrom({ cwd: repositoryWith(), argv: ['--repository', repository], host })).toEqual(
			{ exitCode: 0, output: 'no open pull requests' },
		)
	})
})

describe('orchestrate gather, --json and the repository read', () => {
	it('--json → the gather’s document, exit 0', () => {
		const root = repositoryWith(GITHUB_ORIGIN)
		const entry: Entry = { ...ONE, queued: true, checks: [['Check', 'passed']] }
		const { host } = fakeHost({ entries: [entry] })

		const result = gatherFrom({ cwd: root, argv: ['--json'], host }) as {
			exitCode: number
			output: string
		}

		expect([result.exitCode, result.output && JSON.parse(result.output)]).toStrictEqual([
			0,
			{
				schema: 1,
				repository: realpathSync.native(root),
				changeRequests: [{ ...listedOf(entry), queued: true, checks: checksOf(entry) }],
			},
		])
	})

	it('--json with none open → a document with no change request, exit 0', () => {
		const root = repositoryWith(GITHUB_ORIGIN)
		const { host } = fakeHost()

		const result = gatherFrom({ cwd: root, argv: ['--json'], host }) as {
			exitCode: number
			output: string
		}

		expect([result.exitCode, result.output && JSON.parse(result.output)]).toStrictEqual([
			0,
			{ schema: 1, repository: realpathSync.native(root), changeRequests: [] },
		])
	})

	it('no --repository → the current folder is read', () => {
		const root = repositoryWith(GITHUB_ORIGIN)
		const { host, listedRoots } = fakeHost()

		gatherFrom({ cwd: root, host })

		expect(listedRoots).toEqual([root])
	})

	it('a relative --repository → resolved against the current folder', () => {
		const root = repositoryWith(GITHUB_ORIGIN)
		mkdirSync(join(root, 'sub'))
		const { host, listedRoots } = fakeHost()

		gatherFrom({ cwd: root, argv: ['--repository', 'sub'], host })

		expect(listedRoots).toEqual([join(root, 'sub')])
	})

	it('a state home inside the repository → read all the same, exit 0', () => {
		const root = repositoryWith(GITHUB_ORIGIN)
		const { host } = fakeHost()
		const environment = { XDG_STATE_HOME: join(root, 'state') }

		expect(gatherFrom({ cwd: root, host, environment })).toEqual({
			exitCode: 0,
			output: 'no open pull requests',
		})
	})

	it('no host given → the repository’s own vendor is asked: none serves it, its refusal, exit 1', () => {
		const root = repositoryWith('https://git.company.com/team/repo.git')

		expect(gatherFrom({ cwd: root })).toEqual({
			exitCode: 1,
			output: expect.stringContaining('git.company.com'),
		})
	})
})

describe('orchestrate gather, refusals', () => {
	it.each<{ refused: Read }>([{ refused: 'list' }, { refused: 'checks' }, { refused: 'queued' }])(
		'the $refused read refused → the refusal line, --json { error, next }, exit 1, nothing partial',
		({ refused }) => {
			const cwd = repositoryWith(GITHUB_ORIGIN)
			const { host } = fakeHost({ entries: [ONE], refused })
			const error = `gh: the ${refused} read refused`

			expect([gatherFrom({ cwd, host }), gatherFrom({ cwd, argv: ['--json'], host })]).toEqual([
				{ exitCode: 1, output: error },
				{ exitCode: 1, output: JSON.stringify({ error, next: null }) },
			])
		},
	)

	it.each([
		{ label: 'missing', path: 'gone' },
		{ label: 'a file', path: 'file.txt' },
	])(
		'--repository $label → not a directory, no usage line, exit 2, the host never asked',
		({ path }) => {
			const cwd = temporaryFolder('dialecte-gather-verb-')
			writeFileSync(join(cwd, 'file.txt'), 'x')
			const { host, listedRoots } = fakeHost()
			const error = `${join(cwd, path)} is not a directory`
			const argv = ['--repository', path]

			expect([
				gatherFrom({ cwd, argv, host }),
				gatherFrom({ cwd, argv: [...argv, '--json'], host }),
				listedRoots,
			]).toEqual([
				{ exitCode: 2, output: error },
				{ exitCode: 2, output: JSON.stringify({ error, next: null }) },
				[],
			])
		},
	)
})
