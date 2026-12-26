/** The `orchestrate` verbs that answer lanes and who holds them, and the one document they print. */
import { resolve } from 'node:path'

import { errorTextOf } from '../lib/error-reason.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { loadOrchestratorState } from '../lib/orchestrator/load-orchestrator-state.ts'
import { OrchestratorFault } from '../lib/orchestrator/orchestrator-fault.ts'
import {
	candidateLanes,
	initialOrchestratorState,
	lanesWithRepositories,
	lanesWithSession,
} from '../lib/orchestrator/orchestrator-lanes.ts'
import {
	callerRepositoryOf,
	repositoryPathOf,
	workspaceRepositories,
} from '../lib/orchestrator/select-orchestrator-workspace.ts'
import { underStateLock } from '../lib/orchestrator/under-state-lock.ts'
import { writeOrchestratorState } from '../lib/orchestrator/write-orchestrator-state.ts'
import { jsonOf, textOf } from '../lib/print/print.ts'
import { RECORD_LOCK_WAIT_MS } from '../lib/store/update-record.constants.ts'
import { ORCHESTRATE_LANES_TEXTS } from './orchestrate.constants.ts'

import type {
	OrchestrateLanes,
	OrchestrateLanesLane,
} from '../factory/json-schema/generated/orchestrate-lanes.schema.generated.ts'
import type {
	OrchestratorState,
	OrchestratorStateLane,
} from '../factory/json-schema/generated/orchestrator-state.schema.generated.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { OrchestratorPaths } from '../lib/orchestrator/orchestrator.types.ts'
import type {
	OrchestrateCurrentParams,
	OrchestrateInitParams,
	OrchestrateLaneParams,
	OrchestrateTakeoverParams,
	StateRewrittenParams,
} from './orchestrate.types.ts'

/**
 * Writes the missing state of a workspace, one lane per repository: the named `repos`, else its checkouts. Refused with
 * nothing written: exit 2 for a `--repo` in no checkout of the workspace or for no repository, exit 1 for a state
 * already there or damaged, a held lock or a failed write.
 */
export function orchestrateInit(params: OrchestrateInitParams): CommandResult {
	const { paths, cwd, repos, json } = params
	const { root } = paths.workspace
	let listed
	try {
		listed =
			repos === undefined ? foundRepositories({ root }) : namedRepositories({ cwd, repos, root })
	} catch (error) {
		return refusal({ message: errorTextOf(error), exitCode: 2, json })
	}
	if ('refusal' in listed) return refusal({ message: listed.refusal, exitCode: 2, json })
	return writtenUnderLock({
		paths,
		json,
		waitMs: params.lockWaitMs ?? RECORD_LOCK_WAIT_MS,
		run: function writeMissingState() {
			const found = stateFoundRefusal({ paths })
			if (found !== undefined) return refusal({ message: found, exitCode: 1, json })
			const state = initialOrchestratorState({
				workspace: paths.workspace,
				repositories: listed.repositories,
				now: params.now ?? new Date(),
			})
			writeOrchestratorState({ paths, state })
			return lanesAnswer({ paths, written: true, lanes: state.lanes, json })
		},
	})
}

/** Sets the repositories of one lane, adding it when the name is new; exit codes as `init`'s, 1 with no state. */
export function orchestrateLane(params: OrchestrateLaneParams): CommandResult {
	const { paths, cwd, name, repos, json } = params
	const named = namedRepositories({ cwd, repos, root: paths.workspace.root })
	if ('refusal' in named) return refusal({ message: named.refusal, exitCode: 2, json })
	return stateRewritten({
		...params,
		change: (state) =>
			lanesWithRepositories({ lanes: state.lanes, name, repos: named.repositories }),
	})
}

/** Records the session on the one lane the caller means. */
export function orchestrateTakeover(params: OrchestrateTakeoverParams): CommandResult {
	const { session, json } = params
	return stateRewritten({
		...params,
		change: function takeLane(state) {
			const listed = lanesOfCaller({ ...params, lanes: state.lanes })
			if ('refusal' in listed) return listed
			const [found, ...others] = listed.lanes
			if (found === undefined || others.length > 0) {
				const names = listed.lanes.map((lane) => lane.name).join(', ')
				const message = fillMessage({
					template: ORCHESTRATE_LANES_TEXTS.nameOneLane,
					values: { lanes: names },
				})
				return { refusal: refusal({ message, exitCode: 2, json }) }
			}
			const since = (params.now ?? new Date()).toISOString()
			return lanesWithSession({ lanes: state.lanes, found, session: { id: session, since } })
		},
	})
}

/** The lanes the caller means and who holds them; a reader, so it takes no lock. */
export function orchestrateCurrent(params: OrchestrateCurrentParams): CommandResult {
	const { paths, json } = params
	const read = stateOrRefusal({ paths, json })
	if ('refusal' in read) return read.refusal
	const listed = lanesOfCaller({ ...params, lanes: read.state.lanes })
	if ('refusal' in listed) return listed.refusal
	return lanesAnswer({ paths, written: false, lanes: listed.lanes, json })
}

/**
 * Reads the state and writes what `change` makes of its lanes, under the lock: written even when nothing changed, so
 * a stale render is redone, `updatedAt` moved only on a change.
 */
function stateRewritten(params: StateRewrittenParams): CommandResult {
	const { paths, json } = params
	return writtenUnderLock({
		paths,
		json,
		waitMs: params.lockWaitMs ?? RECORD_LOCK_WAIT_MS,
		run: function rewriteState() {
			const read = stateOrRefusal({ paths, json })
			if ('refusal' in read) return read.refusal
			const changed = params.change(read.state)
			if ('refusal' in changed) return changed.refusal
			const written = !read.state.lanes.includes(changed.lane)
			const updatedAt = written ? (params.now ?? new Date()).toISOString() : read.state.updatedAt
			writeOrchestratorState({ paths, state: { ...read.state, lanes: changed.lanes, updatedAt } })
			return lanesAnswer({ paths, written, lanes: [changed.lane], json })
		},
	})
}

/** The state of the workspace, else why the verbs that need one are refused. */
function stateOrRefusal(params: {
	paths: OrchestratorPaths
	json: boolean
}): { state: OrchestratorState } | { refusal: CommandResult } {
	const { paths, json } = params
	try {
		return { state: loadOrchestratorState({ paths }) }
	} catch (error) {
		if (!(error instanceof OrchestratorFault)) throw error
		const message =
			error.code === 'state-missing'
				? fillMessage({
						template: ORCHESTRATE_LANES_TEXTS.noState,
						values: { key: paths.workspace.key },
					})
				: error.message
		return { refusal: refusal({ message, exitCode: 1, json }) }
	}
}

/**
 * The lanes a caller means, else why the named lane or the caller's repository gives none. A state holding no lane,
 * asked from no repository, answers none.
 */
function lanesOfCaller(params: {
	paths: OrchestratorPaths
	cwd: string
	lane: string | undefined
	lanes: readonly OrchestratorStateLane[]
	json: boolean
}): { lanes: readonly OrchestratorStateLane[] } | { refusal: CommandResult } {
	const { lane: name, lanes, json } = params
	const repository = callerRepositoryOf({ cwd: params.cwd, root: params.paths.workspace.root })
	const candidates = candidateLanes({ lanes, name, repository })
	function refused(message: string): { refusal: CommandResult } {
		return { refusal: refusal({ message, exitCode: 2, json }) }
	}
	if (candidates.length === 0 && name !== undefined) {
		const values = { lane: name, lanes: lanes.map((lane) => lane.name).join(', ') }
		return refused(fillMessage({ template: ORCHESTRATE_LANES_TEXTS.unknownLane, values }))
	}
	if (candidates.length === 0 && repository !== undefined) {
		const values = { repository }
		return refused(fillMessage({ template: ORCHESTRATE_LANES_TEXTS.noLane, values }))
	}
	return { lanes: candidates }
}

/** The repositories `init` finds in the workspace. */
function foundRepositories(params: {
	root: string
}): { repositories: readonly string[] } | { refusal: string } {
	const repositories = workspaceRepositories(params)
	if (repositories.length > 0) return { repositories }
	return {
		refusal: fillMessage({ template: ORCHESTRATE_LANES_TEXTS.noRepository, values: params }),
	}
}

/** The repositories the `--repo` values name, sorted and unique. */
// dialecte-allow duplicate-read: resolves the --repo words of the lane verbs to checkouts; namedRepositoryOf reads a brief's declared repository
function namedRepositories(params: {
	cwd: string
	repos: readonly string[]
	root: string
}): { repositories: readonly string[] } | { refusal: string } {
	const { cwd, repos, root } = params
	const named = new Set<string>()
	for (const value of repos) {
		const path = resolve(cwd, value)
		const repository = repositoryPathOf({ path, root })
		if (repository === undefined)
			return {
				refusal: fillMessage({
					template: ORCHESTRATE_LANES_TEXTS.notACheckout,
					values: { value, path, root },
				}),
			}
		named.add(repository)
	}
	return { repositories: [...named].sort() }
}

/** Why the state is not a missing one: it is there, or it cannot be taken as absent. */
function stateFoundRefusal(params: { paths: OrchestratorPaths }): string | undefined {
	try {
		loadOrchestratorState(params)
	} catch (error) {
		if (!(error instanceof OrchestratorFault)) throw error
		return error.code === 'state-missing' ? undefined : error.message
	}
	return fillMessage({
		template: ORCHESTRATE_LANES_TEXTS.exists,
		values: { key: params.paths.workspace.key },
	})
}

/** `run` under the state lock; a lock not taken and any error on the way or under it are refusals. */
// dialecte-allow duplicate-read: answers the state lock and a failed write as command refusals; underStationLock holds a lot station
function writtenUnderLock(params: {
	paths: OrchestratorPaths
	json: boolean
	waitMs: number
	run: () => CommandResult
}): CommandResult {
	const { paths, json, waitMs, run } = params
	try {
		const locked = underStateLock({ paths, waitMs, run })
		if ('value' in locked) return locked.value
		const message = fillMessage({
			template: ORCHESTRATE_LANES_TEXTS.locked,
			values: { pid: String(locked.heldBy) },
		})
		return refusal({ message, exitCode: 1, json })
	} catch (error) {
		const message = fillMessage({
			template: ORCHESTRATE_LANES_TEXTS.writeFailed,
			values: { message: errorTextOf(error) },
		})
		return refusal({ message, exitCode: 1, json })
	}
}

function refusal(params: { message: string; exitCode: 1 | 2; json: boolean }): CommandResult {
	const output = params.json
		? jsonOf({ error: params.message, next: null })
		: textOf([params.message])
	return { exitCode: params.exitCode, output }
}

function lanesAnswer(params: {
	paths: OrchestratorPaths
	written: boolean
	lanes: readonly OrchestratorStateLane[]
	json: boolean
}): CommandResult {
	const document: OrchestrateLanes = {
		schema: 1,
		workspace: params.paths.workspace,
		written: params.written,
		lanes: params.lanes.map(({ name, repos, sessions }) => ({
			name,
			repos,
			session: sessions?.at(-1) ?? null,
		})),
	}
	if (params.json) return { exitCode: 0, output: jsonOf(document, 2) }
	const heading = fillMessage({
		template: ORCHESTRATE_LANES_TEXTS.workspace,
		values: { root: document.workspace.root },
	})
	return { exitCode: 0, output: textOf([heading, ...document.lanes.map(laneLine)]) }
}

function laneLine(lane: OrchestrateLanesLane): string {
	const session =
		lane.session === null
			? ORCHESTRATE_LANES_TEXTS.noSession
			: fillMessage({ template: ORCHESTRATE_LANES_TEXTS.session, values: lane.session })
	return fillMessage({
		template: ORCHESTRATE_LANES_TEXTS.lane,
		values: { name: lane.name, session, repos: lane.repos.join(', ') },
	})
}
