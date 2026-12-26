/** A fake GitHub for a scratch world: a `gh` answering the calls of a landing over a bare remote. */
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { GITHUB_CALLS } from '../../../src/lib/host/github/github-calls.constants.ts'
import { impliedFlagsOf } from '../../../src/lib/host/github/run-gh.ts'
import { shellQuote } from '../../../src/lib/shell-quote.ts'
import {
	HOST_BIN_FOLDER,
	HOST_CHECK,
	HOST_COMMIT_IDENTITY,
	HOST_MAIN_FILE,
	HOST_REPOSITORY_URL,
	HOST_STATE_FILE,
	NO_STACK_TEXT,
	QUEUE_SETTINGS_TEXT,
	SWITCH_FLAGS,
	UNKNOWN_CALL_TEXT,
} from './fake-host.constants.ts'

import type { GithubCall } from '../../../src/lib/host/github/github.types.ts'
import type { HostCallSpec } from '../../../src/lib/host/host.types.ts'
import type {
	FakeChangeRequest,
	FakeHost,
	FakeHostAnswer,
	FakeHostArguments,
	FakeHostCall,
	FakeHostChecks,
	FakeHostHandler,
	FakeHostRecord,
} from './fake-host.types.ts'

/** A host in `folder` for the repository pushed to the bare `remote`. */
export async function installFakeHost(params: {
	folder: string
	remote: string
	checks: FakeHostChecks
}): Promise<FakeHost> {
	const binFolder = join(params.folder, HOST_BIN_FOLDER)
	const stateFile = join(params.folder, HOST_STATE_FILE)
	mkdirSync(binFolder, { recursive: true })
	writeRecord({
		stateFile,
		record: {
			remote: params.remote,
			checks: params.checks,
			changeRequests: [],
			unknownCalls: [],
			failedCalls: [],
		},
	})
	const gh = join(binFolder, 'gh')
	const command = [process.execPath, HOST_MAIN_FILE, stateFile].map(shellQuote).join(' ')
	writeFileSync(gh, `#!/bin/sh\nexec ${command} "$@"\n`)
	chmodSync(gh, 0o755)
	return { binFolder, stateFile }
}

/**
 * One `gh` call answered from the state file, which it leaves updated; a call the host does not know, or fails to
 * answer, is kept in it.
 */
export function answerHostCall(params: {
	stateFile: string
	argv: readonly string[]
}): FakeHostAnswer {
	const { stateFile, argv } = params
	const record: FakeHostRecord = JSON.parse(readFileSync(stateFile, 'utf8'))
	const known = readHostCall({ argv })
	const handler = known === undefined ? undefined : handlerOf(known.call)
	if (known === undefined || handler?.positionals !== known.positionals.length) {
		record.unknownCalls.push([...argv])
		writeRecord({ stateFile, record })
		return { error: `${UNKNOWN_CALL_TEXT} gh ${argv.join(' ')}` }
	}
	try {
		const answer = handler.answer({
			record,
			positionals: known.positionals,
			options: known.options,
		})
		writeRecord({ stateFile, record })
		return answer
	} catch (error) {
		return keepFailedCall({ stateFile, argv, error })
	}
}

/** The refusal of a call that threw, kept in the state as it was before the call. */
function keepFailedCall(params: {
	stateFile: string
	argv: readonly string[]
	error: unknown
}): FakeHostAnswer {
	const { stateFile, argv } = params
	const record: FakeHostRecord = JSON.parse(readFileSync(stateFile, 'utf8'))
	const error = params.error instanceof Error ? params.error.message : String(params.error)
	record.failedCalls.push({ argv: [...argv], error })
	writeRecord({ stateFile, record })
	return { error }
}

function writeRecord(params: { stateFile: string; record: FakeHostRecord }): void {
	writeFileSync(params.stateFile, `${JSON.stringify(params.record, null, '\t')}\n`)
}

/** The entry of the call table the argv is: its words, endpoint, declared flags and implied flags; else undefined. */
function readHostCall(params: { argv: readonly string[] }): FakeHostCall | undefined {
	for (const [name, spec] of Object.entries<HostCallSpec>(GITHUB_CALLS)) {
		const head = [...spec.words, ...(spec.endpoint === undefined ? [] : [spec.endpoint])]
		const implied = impliedFlagsOf(spec)
		const end = params.argv.length - implied.length
		if (!isSameArgs({ left: params.argv.slice(0, head.length), right: head })) continue
		if (!isSameArgs({ left: params.argv.slice(end), right: implied })) continue
		const read = readArguments({ args: params.argv.slice(head.length, end), flags: spec.flags })
		if (read !== undefined) return { call: name as GithubCall, ...read }
	}
	return undefined
}

function isSameArgs(params: { left: readonly string[]; right: readonly string[] }): boolean {
	return (
		params.left.length === params.right.length &&
		params.left.every((arg, index) => arg === params.right[index])
	)
}

/** The positional arguments and the flags' values; undefined when a flag is not one of `flags`. */
function readArguments(params: {
	args: readonly string[]
	flags: readonly string[]
}): FakeHostArguments | undefined {
	const positionals: string[] = []
	const options: Record<string, string[]> = {}
	const rest = [...params.args]
	for (let arg = rest.shift(); arg !== undefined; arg = rest.shift()) {
		// a lone `-` is a value (standard input), never a flag
		if (arg === '-' || !arg.startsWith('-')) {
			positionals.push(arg)
			continue
		}
		if (!params.flags.includes(arg)) return undefined
		const values = (options[arg] ??= [])
		if (!SWITCH_FLAGS.includes(arg)) values.push(rest.shift() ?? '')
	}
	return { positionals, options }
}

/** How the host answers a call a landing makes; undefined for any other entry of the table. */
function handlerOf(call: GithubCall): FakeHostHandler | undefined {
	switch (call) {
		case 'viewPullRequest':
			return { positionals: 1, answer: viewChangeRequest }
		case 'viewChecks':
			return { positionals: 1, answer: viewChecks }
		case 'createPullRequest':
			return { positionals: 0, answer: createChangeRequest }
		case 'readyPullRequest':
			return { positionals: 1, answer: readyChangeRequest }
		case 'mergePullRequest':
			return { positionals: 1, answer: queueChangeRequest }
		case 'editPullRequest':
			return { positionals: 1, answer: editChangeRequest }
		case 'queuedState':
			return { positionals: 0, answer: readQueuedState }
		case 'queueSettings':
			return { positionals: 0, answer: readQueueSettings }
		// the probe of the gh-stack extension, answered as not installed: a call the host knows
		case 'stackHelp':
			return { positionals: 0, answer: refuseStacks }
		default:
			return undefined
	}
}

function refuseStacks(): FakeHostAnswer {
	return { error: NO_STACK_TEXT }
}

/** The change request `ref` names: its number, or a branch's newest. */
function findChangeRequest(params: {
	record: FakeHostRecord
	ref: string
}): FakeChangeRequest | undefined {
	return [...params.record.changeRequests]
		.reverse()
		.find((each) => String(each.number) === params.ref || each.branch === params.ref)
}

/** `answer` of the change request `ref` names; gh's refusal when there is none. */
function withChangeRequest(params: {
	record: FakeHostRecord
	ref: string
	answer: (changeRequest: FakeChangeRequest) => FakeHostAnswer
}): FakeHostAnswer {
	const found = findChangeRequest(params)
	return found === undefined
		? { error: `no pull requests found for branch "${params.ref}"` }
		: params.answer(found)
}

function urlOf(changeRequest: FakeChangeRequest): string {
	return `${HOST_REPOSITORY_URL}/pull/${changeRequest.number}`
}

function headOf(params: { record: FakeHostRecord; changeRequest: FakeChangeRequest }): string {
	const { record, changeRequest } = params
	return (
		changeRequest.mergedHead ??
		remoteGit({ remote: record.remote, args: ['rev-parse', `refs/heads/${changeRequest.branch}`] })
	)
}

function viewChangeRequest(params: FakeHostArguments & { record: FakeHostRecord }): FakeHostAnswer {
	const { record } = params
	return withChangeRequest({
		record,
		ref: params.positionals[0],
		answer: function view(found) {
			return {
				output: JSON.stringify({
					number: found.number,
					url: urlOf(found),
					title: found.title,
					body: found.body,
					state: found.mergedHead === undefined ? 'OPEN' : 'MERGED',
					isDraft: found.draft,
					autoMergeRequest: found.queued ? {} : null,
					headRefOid: headOf({ record, changeRequest: found }),
					baseRefName: found.base,
				}),
			}
		},
	})
}

function viewChecks(params: FakeHostArguments & { record: FakeHostRecord }): FakeHostAnswer {
	const { record } = params
	return withChangeRequest({
		record,
		ref: params.positionals[0],
		answer: function view(found) {
			const outcome =
				record.checks === 'green'
					? { status: 'COMPLETED', conclusion: 'SUCCESS' }
					: { status: 'IN_PROGRESS', conclusion: '' }
			return {
				output: JSON.stringify({
					headRefOid: headOf({ record, changeRequest: found }),
					statusCheckRollup: [{ ...HOST_CHECK, ...outcome }],
				}),
			}
		},
	})
}

function createChangeRequest(
	params: FakeHostArguments & { record: FakeHostRecord },
): FakeHostAnswer {
	const { record, options } = params
	const changeRequest: FakeChangeRequest = {
		number: record.changeRequests.length + 1,
		branch: options['--head']?.[0] ?? '',
		base: options['--base']?.[0] ?? '',
		title: options['--title']?.[0] ?? '',
		body: options['--body']?.[0] ?? '',
		draft: options['--draft'] !== undefined,
		queued: false,
	}
	record.changeRequests.push(changeRequest)
	return { output: `${urlOf(changeRequest)}\n` }
}

function readyChangeRequest(
	params: FakeHostArguments & { record: FakeHostRecord },
): FakeHostAnswer {
	return withChangeRequest({
		record: params.record,
		ref: params.positionals[0],
		answer: function ready(found) {
			found.draft = params.options['--undo'] !== undefined
			return { output: '' }
		},
	})
}

/** `gh pr merge --auto` queues, and merges at once when the checks are green; `--disable-auto` takes it back. */
function queueChangeRequest(
	params: FakeHostArguments & { record: FakeHostRecord },
): FakeHostAnswer {
	const { record } = params
	return withChangeRequest({
		record,
		ref: params.positionals[0],
		answer: function queue(found) {
			found.queued = params.options['--disable-auto'] === undefined
			if (found.queued && !found.draft && record.checks === 'green')
				squashMerge({ record, changeRequest: found })
			return { output: '' }
		},
	})
}

/** The change request merged into its base on the remote as one commit, as the queue does; its head kept. */
function squashMerge(params: { record: FakeHostRecord; changeRequest: FakeChangeRequest }): void {
	const { record, changeRequest } = params
	const { remote } = record
	const head = headOf(params)
	const base = `refs/heads/${changeRequest.base}`
	const parent = remoteGit({ remote, args: ['rev-parse', base] })
	const tree = remoteGit({ remote, args: ['merge-tree', '--write-tree', parent, head] })
	const message = [`${changeRequest.title} (#${changeRequest.number})`, changeRequest.body]
	const commit = remoteGit({
		remote,
		args: ['commit-tree', tree, '-p', parent, ...message.flatMap((text) => ['-m', text])],
	})
	remoteGit({ remote, args: ['update-ref', base, commit, parent] })
	changeRequest.mergedHead = head
	changeRequest.queued = false
}

/** One git command in the bare remote; its output, trimmed. */
function remoteGit(params: { remote: string; args: readonly string[] }): string {
	const run = spawnSync('git', params.args, {
		cwd: params.remote,
		encoding: 'utf8',
		env: { ...process.env, ...HOST_COMMIT_IDENTITY },
	})
	if (run.status !== 0) throw new Error(`git ${params.args.join(' ')}: ${run.stderr.trim()}`)
	return run.stdout.trim()
}

function editChangeRequest(params: FakeHostArguments & { record: FakeHostRecord }): FakeHostAnswer {
	const { options } = params
	return withChangeRequest({
		record: params.record,
		ref: params.positionals[0],
		answer: function edit(found) {
			found.base = options['--base']?.[0] ?? found.base
			found.title = options['--title']?.[0] ?? found.title
			// the adapter gives the body on the input (`--body-file -`)
			if (options['--body-file'] !== undefined) found.body = readFileSync(0, 'utf8')
			return { output: '' }
		},
	})
}

/** The number the GraphQL reads are asked about (`-F number=<n>`). */
function queriedNumberOf(options: FakeHostArguments['options']): string {
	const field = options['-F']?.find((each) => each.startsWith('number='))
	return field?.slice('number='.length) ?? ''
}

function readQueuedState(params: FakeHostArguments & { record: FakeHostRecord }): FakeHostAnswer {
	return withChangeRequest({
		record: params.record,
		ref: queriedNumberOf(params.options),
		answer: function read(found) {
			return {
				output: JSON.stringify({
					isInMergeQueue: found.queued,
					autoMergeRequest: found.queued ? {} : null,
				}),
			}
		},
	})
}

function readQueueSettings(): FakeHostAnswer {
	return { output: QUEUE_SETTINGS_TEXT }
}
