/**
 * The host lines: every read of the vendor probed once through the adapter's own code. All seams are injected (the
 * adapter, the runner of the probe-only reads, the version reads), so no test reaches a real `gh`.
 */
import {
	changeRequest73,
	fakeDescribe,
	fakeHost,
	fakeRun,
	linesOf,
} from '../../../test/host-lines-fakes.ts'
import { takeRefusingGhCalls } from '../../../test/suite-guard/refusing-gh.ts'
import { GITHUB_CALLS } from '../host/github/github-calls.constants.ts'
import { GITHUB_PROBES } from '../host/github/github-probes.ts'
import { HOST_READ_METHODS } from '../host/host.constants.ts'

import { afterEach, describe, expect, expectTypeOf, it } from 'vitest'

import type {
	HostAdapter,
	HostCallTable,
	HostToolRun,
	HostLine,
	HostProbe,
	HostReadAdapter,
	HostSubjectProbe,
	HostVendor,
} from '../host/host.types.ts'

const READS = [
	'listMergedPullRequests',
	'viewPullRequest',
	'viewChecks',
	'queuedState',
	'reviewComments',
	'stackHelp',
	'listOpenPullRequests',
] as const

/** The vendor's subject read: the newest merged change request, which the other reads take. */
const MERGED_LIST = READS[0]
const CHANGE_REQUEST = changeRequest73()

function lineOf(params: { lines: HostLine[]; subject: string }): HostLine | undefined {
	return params.lines.find((line) => line.subject === params.subject)
}

/** The lines of the reads, by read, in the table's order. */
function readStatuses(lines: HostLine[]): [string, string | undefined][] {
	return READS.map((read) => [read, lineOf({ lines, subject: read })?.status])
}

// no row reaches the suite's refusing gh: every read goes through an injected seam
afterEach(() => {
	expect(takeRefusingGhCalls()).toEqual([])
})

describe('hostLines, the reads', () => {
	it('every read answering → exactly one ok line per read of the table, none other than ok', () => {
		const lines = linesOf({})

		expect(readStatuses(lines)).toEqual(READS.map((read) => [read, 'ok']))
		expect(
			lines.map((line) => line.subject).filter((subject) => READS.some((read) => read === subject)),
		).toHaveLength(READS.length)
		expect(lines.filter((line) => line.status !== 'ok')).toEqual([])
	})

	it.each([
		{
			label: 'listing the merged pull requests refused by gh',
			read: 'listMergedPullRequests',
			run: { [MERGED_LIST]: { refusal: 'gh pr list: HTTP 502' } },
			detail: 'gh pr list: HTTP 502',
		},
		{
			label: 'the review comments refused by gh',
			read: 'reviewComments',
			run: { reviewComments: { refusal: 'gh api: HTTP 403' } },
			detail: 'gh api: HTTP 403',
		},
		{
			label: 'the pull request read refused',
			read: 'viewPullRequest',
			host: { readChangeRequest: () => ({ refusal: 'gh pr view: unknown field' }) },
			detail: 'gh pr view: unknown field',
		},
		{
			label: 'the checks read refused',
			read: 'viewChecks',
			host: { readChecks: () => ({ refusal: 'gh pr view: no head' }) },
			detail: 'gh pr view: no head',
		},
		{
			label: 'the queued read refused',
			read: 'queuedState',
			host: { readQueued: () => ({ refusal: 'gh api graphql: not the JSON it writes' }) },
			detail: 'gh api graphql: not the JSON it writes',
		},
	] satisfies {
		label: string
		read: string
		run?: Record<string, { refusal: string }>
		host?: Partial<HostAdapter>
		detail: string
	}[])('$label → an error line carrying gh’s first line', ({ read, run, host, detail }) => {
		const lines = linesOf({ run: fakeRun(run), host: fakeHost(host) })

		expect(lineOf({ lines, subject: read })).toMatchObject({ status: 'error' })
		expect(lineOf({ lines, subject: read })?.detail).toContain(detail)
	})

	it('the no-pull-request read of a branch that cannot exist answering a refusal (its text changed) → an error line naming it', () => {
		const host = fakeHost({
			readChangeRequest: ({ ref }) =>
				ref === '73' ? CHANGE_REQUEST : { refusal: 'gh pr view: Could not resolve to a branch' },
		})

		const line = lineOf({ lines: linesOf({ host }), subject: 'viewPullRequest' })

		expect(line?.status).toBe('error')
		expect(line?.detail).toMatch(/no pull request/i)
	})

	it.each([
		{
			label: 'the reference comments holding no reply',
			output: '{"id":1,"path":"a.go","line":4,"body":"x","replyTo":null}',
		},
		{
			label: 'the reference comments holding replies but no line',
			output:
				'{"id":1,"path":"a.go","line":null,"body":"x","replyTo":null}\n{"id":2,"path":"a.go","line":null,"body":"y","replyTo":1}',
		},
	])('$label → an error line saying the review-comment keys changed', ({ output }) => {
		const line = lineOf({
			lines: linesOf({ run: fakeRun({ reviewComments: { output } }) }),
			subject: 'reviewComments',
		})

		expect(line?.status).toBe('error')
		expect(line?.detail).toContain('review-comment keys changed')
	})
})

describe('hostLines, the open change requests', () => {
	const LISTED = {
		number: 73,
		url: 'https://github.com/example/repo/pull/73',
		title: 'a title',
		draft: false,
		head: 'abc',
		branch: 'feat/x',
		base: 'main',
	}
	const OVER = 'gh pr list: more than 100 open pull requests'
	it.each([
		{
			label: 'two open',
			answer: [LISTED, { ...LISTED, number: 74 }],
			status: 'ok',
			detail: '2 open read',
		},
		{ label: 'none open', answer: [], status: 'ok', detail: '0 open read' },
		{ label: 'more than the limit', answer: { refusal: OVER }, status: 'warning', detail: OVER },
		{
			label: 'gh failing',
			answer: { refusal: 'gh pr list: HTTP 502' },
			status: 'error',
			detail: 'gh pr list: HTTP 502',
		},
		{
			label: 'an answer that does not read',
			answer: { refusal: 'gh pr list: not the JSON it writes: {}' },
			status: 'error',
			detail: 'gh pr list: not the JSON it writes: {}',
		},
		{
			label: 'gh failing with a text saying "more than"',
			answer: { refusal: 'gh pr list: more than one remote' },
			status: 'error',
			detail: 'gh pr list: more than one remote',
		},
	])('$label → the list read’s line is $status', ({ answer, status, detail }) => {
		const host = fakeHost({ listOpenChangeRequests: () => answer })

		expect(lineOf({ lines: linesOf({ host }), subject: 'listOpenPullRequests' })).toEqual({
			status,
			subject: 'listOpenPullRequests',
			detail,
		})
	})
})

describe('hostLines, what cannot be probed here', () => {
	it('no merged pull request → one line per read: the subject and the reads that need a pull request warn, the others stay ok, no error', () => {
		const lines = linesOf({ run: fakeRun({ [MERGED_LIST]: { output: '[]' } }) })

		expect(readStatuses(lines)).toEqual([
			['listMergedPullRequests', 'warning'],
			['viewPullRequest', 'warning'],
			['viewChecks', 'warning'],
			['queuedState', 'warning'],
			['reviewComments', 'ok'],
			['stackHelp', 'ok'],
			['listOpenPullRequests', 'ok'],
		])
		expect(lines.filter((line) => line.status === 'error')).toEqual([])
	})

	it('gh-stack absent → a warning on its read, never an error', () => {
		const lines = linesOf({
			host: fakeHost({ probeStacks: () => ({ stacks: false, why: 'gh stack is not installed' }) }),
			describe: fakeDescribe({ stack: 'absent' }),
		})

		expect(lineOf({ lines, subject: 'stackHelp' })?.status).toBe('warning')
		expect(lines.filter((line) => line.status === 'error')).toEqual([])
	})

	it.each([
		{ label: 'gh', versions: { cli: '2.99.0' }, older: '2.99.0', recorded: '2.104.0' },
		{ label: 'gh-stack', versions: { stack: '0.2.9' }, older: '0.2.9', recorded: '0.3.0' },
	])(
		'$label older than the recorded version (numbers, not text, compared) → a warning naming both, never an error',
		({ versions, older, recorded }) => {
			const lines = linesOf({ describe: fakeDescribe(versions) })

			const warnings = lines.filter((line) => line.status === 'warning')
			expect(warnings).toHaveLength(1)
			expect(warnings[0]?.detail).toContain(older)
			expect(warnings[0]?.detail).toContain(recorded)
			expect(lines.filter((line) => line.status === 'error')).toEqual([])
		},
	)
})

describe('hostLines, the versions', () => {
	it('gh newer than the recorded version → an ok line naming both versions', () => {
		const lines = linesOf({ describe: fakeDescribe({ cli: '2.105.0' }) })

		const named = lines.filter(
			(line) => line.detail.includes('2.105.0') && line.detail.includes('2.104.0'),
		)
		expect(named.map((line) => line.status)).toEqual(['ok'])
		expect(lines.filter((line) => line.status !== 'ok')).toEqual([])
	})

	it('gh answering a pre-release newer than the recorded one (2.104.1-pre) → an ok line naming both versions', () => {
		const lines = linesOf({ describe: fakeDescribe({ cli: '2.104.1-pre' }) })

		const named = lines.filter(
			(line) => line.detail.includes('2.104.1-pre') && line.detail.includes('2.104.0'),
		)
		expect(named.map((line) => line.status)).toEqual(['ok'])
		expect(named[0]?.detail).toContain('newer than the recorded')
		expect(lines.filter((line) => line.status !== 'ok')).toEqual([])
	})

	it('git below the floor → an error line carrying the version line', () => {
		const lines = linesOf({ git: 'git version 2.37.9' })

		const errors = lines.filter((line) => line.status === 'error')
		expect(errors).toHaveLength(1)
		expect(errors[0]?.detail).toContain('git version 2.37.9')
	})

	it('git at the floor → an ok line carrying the version, no line other than ok', () => {
		const lines = linesOf({ git: 'git version 2.38.0' })

		expect(
			lines.filter((line) => line.detail.includes('2.38.0')).map((line) => line.status),
		).toEqual(['ok'])
		expect(lines.filter((line) => line.status !== 'ok')).toEqual([])
	})
})

describe('the probes read only', () => {
	const OK_LINE: HostLine = { status: 'ok', subject: 'x', detail: 'x' }

	it.each([
		{ label: 'every read answering', run: fakeRun(), host: fakeHost() },
		{
			label: 'no merged pull request',
			run: fakeRun({ [MERGED_LIST]: { output: '[]' } }),
			host: fakeHost(),
		},
		{
			label: 'every read refused',
			run: fakeRun({ [MERGED_LIST]: { refusal: 'gh: HTTP 502' } }),
			host: fakeHost({
				readChangeRequest: () => ({ refusal: 'x' }),
				readChecks: () => ({ refusal: 'x' }),
				readQueued: () => ({ refusal: 'x' }),
				listOpenChangeRequests: () => ({ refusal: 'x' }),
				probeStacks: () => ({ stacks: false, why: 'x' }),
			}),
		},
	])('$label → every probe set runs without calling a write method', ({ run, host }) => {
		expect(() => linesOf({ run, host })).not.toThrow()
	})

	it('the fake host throws on every write method, naming it', () => {
		const host = fakeHost()

		expect(() => host.queueChangeRequest({ root: '', number: 1, draft: false })).toThrow(
			'a probe called the write queueChangeRequest',
		)
		expect(() => host.openFiles({ root: '', url: 'u' })).toThrow(
			'a probe called the write openFiles',
		)
	})

	it('the host a probe gets is the read methods of the constant only: a write method does not compile', () => {
		function queues({ host }: Parameters<HostProbe>[0]): ReturnType<HostProbe> {
			// @ts-expect-error a probe's host has no write method
			host.queueChangeRequest({ root: '', number: 1, draft: false })
			return OK_LINE
		}

		expectTypeOf<keyof HostReadAdapter>().toEqualTypeOf<(typeof HOST_READ_METHODS)[number]>()
		expect(() => queues({ root: '', host: fakeHost(), run: fakeRun(), subject: 'x' })).toThrow(
			'a probe called the write queueChangeRequest',
		)
		expect([...HOST_READ_METHODS].sort()).toEqual(
			[
				'listOpenChangeRequests',
				'probeStacks',
				'readChecks',
				'readChangeRequest',
				'readQueueKind',
				'readQueued',
			].sort(),
		)
	})

	it('the run a probe gets takes the read calls of its vendor’s table only: a write call does not compile', () => {
		function merges({ run, root }: Parameters<HostProbe<typeof GITHUB_CALLS>>[0]): HostLine {
			// @ts-expect-error mergePullRequest is a write call of the table
			run({ root, call: 'mergePullRequest' })
			run({ root, call: 'viewChecks' })
			return OK_LINE
		}

		expectTypeOf<Parameters<(typeof GITHUB_PROBES)['viewChecks']>[0]['run']>().toEqualTypeOf<
			HostToolRun<typeof GITHUB_CALLS>
		>()
		expect(merges({ root: '', host: fakeHost(), run: fakeRun(), subject: 'x' })).toEqual(OK_LINE)
	})
})

describe('a vendor whose table has a read without a probe', () => {
	const calls = {
		first: { words: ['first'], flags: [], kind: 'read' },
		second: { words: ['second'], flags: [], kind: 'read' },
		third: { words: ['third'], flags: [], kind: 'write' },
	} as const satisfies HostCallTable
	function probe(): ReturnType<HostProbe> {
		return { status: 'ok', subject: 'x', detail: 'x' }
	}
	function find(): ReturnType<HostSubjectProbe> {
		return { line: { status: 'ok', subject: 'x', detail: 'x' } }
	}
	const base = {
		name: 'github',
		tool: 'tool',
		remoteHosts: [],
		nouns: { changeRequestNoun: 'change', changeRequestNouns: 'changes' },
		changeRequestTemplate: 'template.md',
		nounWords: [],
		nounPathPattern: /change/,
		calls,
		recordedVersions: {},
		subject: { call: 'first', find },
		createAdapter: fakeHost,
	} as const

	it('misses a non-subject read → a compile error; one probe per other read (the subject and a write need none) → compiles', () => {
		const complete: HostVendor<typeof calls, 'first'> = { ...base, probes: { second: probe } }
		const missing: HostVendor<typeof calls, 'first'> = {
			...base,
			// @ts-expect-error `second` is a read other than the subject, with no probe
			probes: {},
		}

		expect([complete.probes.second, missing.name]).toEqual([probe, 'github'])
	})

	it('a write as the subject → a compile error', () => {
		const writeSubject: HostVendor<typeof calls, 'third'> = {
			...base,
			// @ts-expect-error a write subject
			subject: { call: 'third', find },
			probes: { first: probe, second: probe },
		}

		expect(writeSubject.subject.call).toBe('third')
	})
})
