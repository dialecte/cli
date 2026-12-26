/** The host check's fakes: an adapter, a runner of the probe-only reads and the version reads, none reaching a real `gh`. */
import { isDeepStrictEqual } from 'node:util'

import { hostLines } from '../src/lib/doctor/host-lines.ts'
import { GITHUB_VENDOR } from '../src/lib/host/github/github-vendor.ts'

import type { HOST_READ_METHODS } from '../src/lib/host/host.constants.ts'
import type {
	ChangeRequest,
	HostAdapter,
	HostDescribe,
	HostLine,
	HostToolRun,
} from '../src/lib/host/host.types.ts'

/** The one change request the fake host knows. */
export function changeRequest73(): ChangeRequest {
	return {
		number: 73,
		url: 'https://github.com/example/repo/pull/73',
		title: 'a title',
		body: 'a body',
		state: 'merged',
		draft: false,
		queued: false,
		head: 'abc',
	}
}

type Answer = { output: string } | { refusal: string }

/** The adapter methods that change the host (or the screen): a probe calling one is a bug. */
type WriteMethod = Exclude<
	keyof HostAdapter,
	(typeof HOST_READ_METHODS)[number] | 'readReviewComments'
>

/** A write method that fails the row the moment a probe calls it. */
function forbidden(name: WriteMethod): () => never {
	return function throwWrite(): never {
		throw new Error(`a probe called the write ${name}`)
	}
}

/** Every write method of the adapter, each throwing (the type forces a new write method to be listed here). */
function writes(): Pick<HostAdapter, WriteMethod> {
	return {
		openChangeRequest: forbidden('openChangeRequest'),
		editChangeRequest: forbidden('editChangeRequest'),
		closeChangeRequest: forbidden('closeChangeRequest'),
		queueChangeRequest: forbidden('queueChangeRequest'),
		draftChangeRequest: forbidden('draftChangeRequest'),
		openFiles: forbidden('openFiles'),
		linkStack: forbidden('linkStack'),
		queueStack: forbidden('queueStack'),
		retargetChangeRequest: forbidden('retargetChangeRequest'),
	}
}

/**
 * An adapter answering as a healthy host does, for pull request 73 only, and throwing on any write method;
 * `overrides` replace what a row changes.
 */
export function fakeHost(overrides: Partial<HostAdapter> = {}): HostAdapter {
	function refuse(): { refusal: string } {
		return { refusal: 'not probed' }
	}
	return {
		...writes(),
		readChangeRequest: ({ ref }) => (ref === '73' ? changeRequest73() : undefined),
		readQueued: ({ number }) =>
			number === 73 ? { queued: false } : { refusal: `gh api graphql: no pull request ${number}` },
		readQueueKind: ({ number }) =>
			number === 73
				? { kind: 'queue', noun: 'merge queue' }
				: { refusal: `gh api graphql: no pull request ${number}` },
		readChecks: ({ number }) =>
			number === 73
				? {
						head: 'abc',
						state: 'green',
						failing: [],
						pending: [],
						checks: [{ name: 'ci-ok', outcome: 'passed' }],
					}
				: { refusal: `gh pr view: no pull request ${number}` },
		readReviewComments: refuse,
		listOpenChangeRequests: () => [],
		probeStacks: () => ({ stacks: true }),
		...overrides,
	}
}

/**
 * The runner of the probe-only reads, answering by call as a healthy gh does; the review comments only for the
 * reference pull request (any other values are refused). `answers` replace a call's output.
 */
export function fakeRun(answers: Partial<Record<string, Answer>> = {}): HostToolRun {
	const REFERENCE = { owner: 'cli', repo: 'cli', number: '15071' }
	const COMMENTS =
		'{"id":1,"path":"a.go","line":4,"body":"x","replyTo":null}\n{"id":2,"path":"a.go","line":4,"body":"y","replyTo":1}'
	return function run(params) {
		const answer = answers[params.call]
		if (answer !== undefined) return answer
		if (params.call === 'listMergedPullRequests') return { output: '[{"number":73}]' }
		if (params.call === 'reviewComments')
			return isDeepStrictEqual(params.values, REFERENCE)
				? { output: COMMENTS }
				: { refusal: `gh api: asked for ${JSON.stringify(params.values)}` }
		return { refusal: `gh ${params.call}: unexpected` }
	}
}

/** The versions the tool and its extension report; a part given as `absent` is not installed. */
export function fakeDescribe(versions: { cli?: string; stack?: string } = {}): HostDescribe {
	return {
		helpOf: () => ({ refusal: 'not probed' }),
		typeOf: () => ({ refusal: 'not probed' }),
		versionOf: function versionOf({ selector }) {
			const version = selector === 'cli' ? (versions.cli ?? '2.104.0') : (versions.stack ?? '0.3.0')
			if (version === 'absent') return { refusal: 'gh stack: unknown command', absent: 'gh-stack' }
			return { raw: `${version}\n`, version }
		},
	}
}

export function linesOf(params: {
	host?: HostAdapter
	run?: HostToolRun
	describe?: HostDescribe
	git?: string
}): HostLine[] {
	return hostLines({
		root: process.cwd(),
		vendor: GITHUB_VENDOR,
		host: params.host ?? fakeHost(),
		run: params.run ?? fakeRun(),
		describe: params.describe ?? fakeDescribe(),
		readGitVersion: () => params.git ?? 'git version 2.54.0 (Apple Git-157)',
	})
}
