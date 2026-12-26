import type { GITHUB_CALLS } from '../../../src/lib/host/github/github-calls.constants.ts'
import type { GithubCall } from '../../../src/lib/host/github/github.types.ts'

/** How the checks of every change request on the fake host stand. */
export type FakeHostChecks = 'green' | 'pending'

/** A fake host: the folder of its `gh`, to put first on the PATH, and the one JSON file of its state. */
export type FakeHost = {
	binFolder: string
	stateFile: string
}

/** A change request the fake host holds; its head is read from the remote while it is open. */
export type FakeChangeRequest = {
	number: number
	branch: string
	base: string
	title: string
	body: string
	draft: boolean
	queued: boolean
	/** The head it was merged at; absent while open. */
	mergedHead?: string
}

/** A call the host failed to answer: its argv, and why. */
export type FakeHostFailedCall = {
	argv: string[]
	error: string
}

/** A flag some call of the adapter's table declares. */
export type GithubFlag = (typeof GITHUB_CALLS)[GithubCall]['flags'][number]

/** What a reader of the state file may count on. */
export type FakeHostState = {
	/** The argv of each call the host does not know, in the order made. */
	unknownCalls: string[][]
	/** Each call the host knows and failed to answer, in the order made. */
	failedCalls: FakeHostFailedCall[]
}

/** The whole state file: what the host answers from, and what a reader may count on. */
export type FakeHostRecord = FakeHostState & {
	/** The bare repository the host serves. */
	remote: string
	checks: FakeHostChecks
	changeRequests: FakeChangeRequest[]
}

/** The arguments of a call after its words: the positional ones, and each flag's values. */
export type FakeHostArguments = {
	positionals: string[]
	options: Readonly<Record<string, readonly string[]>>
}

/** A call the host knows: the entry of the call table it is, with its arguments. */
export type FakeHostCall = FakeHostArguments & { call: GithubCall }

/** What `gh` writes and how it exits. */
export type FakeHostAnswer = { output: string } | { error: string }

/** How the host answers one call of the table: the positional arguments it takes, and its answer. */
export type FakeHostHandler = {
	positionals: number
	answer(params: FakeHostArguments & { record: FakeHostRecord }): FakeHostAnswer
}
