import { homedir } from 'node:os'
import { resolve } from 'node:path'

import { COMMAND_MAP } from '../lib/command-map/command-map.constants.ts'
import { errorTextOf } from '../lib/error-reason.ts'
import { isFolder } from '../lib/file-system.ts'
import { createHost } from '../lib/host/select-host.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { orchestratorPaths } from '../lib/orchestrator/orchestrator-paths.ts'
import { selectOrchestratorWorkspace } from '../lib/orchestrator/select-orchestrator-workspace.ts'
import { printCommandResult } from '../lib/print/command-output.ts'
import { jsonOf, textOf } from '../lib/print/print.ts'
import { readArguments } from '../lib/review-rounds/round-arguments.ts'
import { orchestrateGather } from './orchestrate-gather.ts'
import {
	orchestrateCurrent,
	orchestrateInit,
	orchestrateLane,
	orchestrateTakeover,
} from './orchestrate-lanes.ts'
import { orchestratePersonLines } from './orchestrate-person-lines.ts'
import { orchestrateStatus } from './orchestrate-status.ts'
import { orchestrateTurnInput } from './orchestrate-turn-input.ts'
import {
	ORCHESTRATE_CURRENT_VERB,
	ORCHESTRATE_GATHER_VERB,
	ORCHESTRATE_INIT_VERB,
	ORCHESTRATE_LANE_VERB,
	ORCHESTRATE_PERSON_LINES_VERB,
	ORCHESTRATE_STATUS_VERB,
	ORCHESTRATE_TAKEOVER_VERB,
	ORCHESTRATE_TURN_INPUT_VERB,
	ORCHESTRATE_USAGE_REASONS,
	ORCHESTRATE_VERB_ARGUMENTS,
	ORCHESTRATE_VERBS,
} from './orchestrate.constants.ts'

import type { CommandResult } from '../lib/command-result.types.ts'
import type { OrchestratorPaths } from '../lib/orchestrator/orchestrator.types.ts'
import type { RoundArguments } from '../lib/review-rounds/review-rounds.types.ts'
import type {
	OrchestrateStateRequest,
	OrchestrateVerb,
	RunOrchestrateParams,
} from './orchestrate.types.ts'

/** Print the orchestrator answer with the command result's common stream and exit handling. */
export async function run(argv: string[]): Promise<void> {
	const result = runOrchestrate({
		cwd: process.cwd(),
		argv,
		environment: process.env,
		home: homedir(),
	})
	await printCommandResult({ result })
}

/** The orchestrator answers: the verb is read first, then its own options. */
export function runOrchestrate(params: RunOrchestrateParams): CommandResult {
	const json = params.argv.includes('--json')
	const [first, ...rest] = params.argv
	const verb = first === undefined || first.startsWith('-') ? undefined : first
	if (verb === undefined) return usageExit({ reason: ORCHESTRATE_USAGE_REASONS.noVerb, json })
	if (!isVerb(verb))
		return usageExit({
			reason: fillMessage({ template: ORCHESTRATE_USAGE_REASONS.unknownVerb, values: { verb } }),
			json,
		})
	const read = readArguments({
		argv: rest,
		valueOptions: ORCHESTRATE_VERB_ARGUMENTS[verb].valueOptions,
		flags: ORCHESTRATE_VERB_ARGUMENTS[verb].flags,
		repeatable: ORCHESTRATE_VERB_ARGUMENTS[verb].repeatable,
	})
	if (typeof read === 'string') return usageExit({ reason: read, verb, json })
	const unvalued = unvaluedOptionOf({ verb, read })
	if (unvalued !== undefined)
		return usageExit({
			reason: fillMessage({
				template: ORCHESTRATE_USAGE_REASONS.needsValue,
				values: { option: unvalued },
			}),
			verb,
			json,
		})
	const extra = read.words.slice(ORCHESTRATE_VERB_ARGUMENTS[verb].words ?? 0)
	if (extra.length > 0)
		return usageExit({ reason: `unknown argument ${extra.join(' ')}`, verb, json })
	if (verb === ORCHESTRATE_PERSON_LINES_VERB) {
		const queue = read.values.get('queue')
		if (queue === undefined)
			return usageExit({ reason: ORCHESTRATE_USAGE_REASONS.queueRequired, verb, json })
		return orchestratePersonLines({ cwd: params.cwd, queue, json: read.flags.has('json') })
	}

	if (verb === ORCHESTRATE_TURN_INPUT_VERB) return turnInputAnswer({ run: params, read })

	if (verb === ORCHESTRATE_GATHER_VERB) {
		const root = repositoryRootOf({ cwd: params.cwd, read })
		if (!isFolder(root))
			return notADirectoryExit({ path: root, verb, json: read.flags.has('json') })
		return orchestrateGather({
			root,
			json: read.flags.has('json'),
			host: params.host ?? createHost(),
		})
	}

	const request = stateRequestOf({ verb, read })
	if (typeof request === 'string') return usageExit({ reason: request, verb, json })
	return stateVerbAnswer({ run: params, request, read })
}

/** The folder `--repository` names, the current one by default. */
function repositoryRootOf(params: { cwd: string; read: RoundArguments }): string {
	return resolve(params.cwd, params.read.values.get('repository') ?? params.cwd)
}

function notADirectoryExit(params: {
	path: string
	verb: OrchestrateVerb
	json: boolean
}): CommandResult {
	const { path, verb, json } = params
	const values = { path }
	const reason = fillMessage({ template: ORCHESTRATE_USAGE_REASONS.notADirectory, values })
	return usageExit({ reason, verb, usage: false, json })
}

/** The document of a turn, its required options read first. */
function turnInputAnswer(params: {
	run: RunOrchestrateParams
	read: RoundArguments
}): CommandResult {
	const { run, read } = params
	const verb = ORCHESTRATE_TURN_INPUT_VERB
	const role = read.values.get('role')
	const rules = read.values.get('rules')
	const arrived = read.values.get('arrived')
	function missing(reason: string): CommandResult {
		return usageExit({ reason, verb, json: false })
	}
	if (role === undefined) return missing(ORCHESTRATE_USAGE_REASONS.roleRequired)
	if (rules === undefined) return missing(ORCHESTRATE_USAGE_REASONS.rulesRequired)
	if (arrived === undefined) return missing(ORCHESTRATE_USAGE_REASONS.arrivedRequired)
	const root = repositoryRootOf({ cwd: run.cwd, read })
	if (!isFolder(root)) return notADirectoryExit({ path: root, verb, json: false })
	return orchestrateTurnInput({
		cwd: run.cwd,
		root,
		role,
		rules,
		arrived,
		notes: read.lists.get('notes') ?? [],
		queue: read.values.get('queue'),
		host: run.host ?? createHost(),
		now: run.now ?? new Date(),
		machine: run.machine,
	})
}

/**
 * The first option of a verb that reads the state given no value of its own: an empty one, never read as a default, or
 * one starting `--`, the next option taken for it (an unset, unquoted variable); a path so named is written `./--x`.
 */
function unvaluedOptionOf(params: {
	verb: OrchestrateVerb
	read: RoundArguments
}): string | undefined {
	const { verb, read } = params
	if (verb === ORCHESTRATE_PERSON_LINES_VERB || verb === ORCHESTRATE_GATHER_VERB) return undefined
	const given = [...read.values, ...read.lists].find(([, value]) =>
		[value].flat().some((word) => word === '' || word.startsWith('--')),
	)
	return given?.[0]
}

/** The verb's own words, or why one it requires is missing. */
// dialecte-allow duplicate-read: reads a verb's command-line words; changeRequestStateOf names where a change request stands
function stateRequestOf(params: {
	verb: OrchestrateStateRequest['verb']
	read: RoundArguments
}): OrchestrateStateRequest | string {
	const { verb, read } = params
	const [name] = read.words
	const repos = read.lists.get('repo')
	const session = read.values.get('session')
	const lane = read.values.get('lane')
	if (verb === ORCHESTRATE_STATUS_VERB) return { verb }
	if (verb === ORCHESTRATE_INIT_VERB) return { verb, repos }
	if (verb === ORCHESTRATE_CURRENT_VERB) return { verb, lane }
	if (verb === ORCHESTRATE_TAKEOVER_VERB)
		return session === undefined
			? ORCHESTRATE_USAGE_REASONS.sessionRequired
			: { verb, session, lane }
	if (name === undefined || name === '') return ORCHESTRATE_USAGE_REASONS.laneNameRequired
	return repos === undefined ? ORCHESTRATE_USAGE_REASONS.repoRequired : { verb, name, repos }
}

/**
 * The verbs that read the state: of the given workspace, else of the one inferred from the current folder, else of
 * that folder, except `init`, which writes only where the workspace is told.
 */
function stateVerbAnswer(params: {
	run: RunOrchestrateParams
	request: OrchestrateStateRequest
	read: RoundArguments
}): CommandResult {
	const { request, read } = params
	const { verb } = request
	const { cwd, environment, home } = params.run
	const json = read.flags.has('json')
	function pathsRefusal(reason: string): CommandResult {
		return usageExit({ reason, verb, usage: false, json })
	}
	let paths
	try {
		const given = read.values.get('workspace')
		const workspace =
			given === undefined ? selectOrchestratorWorkspace({ cwd, home }) : resolve(cwd, given)
		if (workspace === undefined && verb === ORCHESTRATE_INIT_VERB)
			return pathsRefusal(
				fillMessage({ template: ORCHESTRATE_USAGE_REASONS.cannotInfer, values: { cwd } }),
			)
		paths = orchestratorPaths({ workspace: workspace ?? cwd, environment, home })
	} catch (error) {
		return pathsRefusal(errorTextOf(error))
	}
	return pathsAnswer({ run: params.run, request, paths, json })
}

/** The answer of the request at the workspace's paths. */
function pathsAnswer(params: {
	run: RunOrchestrateParams
	request: OrchestrateStateRequest
	paths: OrchestratorPaths
	json: boolean
}): CommandResult {
	const { request, paths, json } = params
	const { cwd, now, lockWaitMs } = params.run
	const given = { paths, cwd, json, now, lockWaitMs }
	switch (request.verb) {
		case ORCHESTRATE_STATUS_VERB:
			return orchestrateStatus({ paths, json })
		case ORCHESTRATE_INIT_VERB:
			return orchestrateInit({ ...given, repos: request.repos })
		case ORCHESTRATE_LANE_VERB:
			return orchestrateLane({ ...given, name: request.name, repos: request.repos })
		case ORCHESTRATE_TAKEOVER_VERB:
			return orchestrateTakeover({ ...given, session: request.session, lane: request.lane })
		case ORCHESTRATE_CURRENT_VERB:
			return orchestrateCurrent({ ...given, lane: request.lane })
	}
}

/** Whether the word is one of the verbs. */
function isVerb(word: string): word is OrchestrateVerb {
	return (ORCHESTRATE_VERBS as readonly string[]).includes(word)
}

function usageExit(params: {
	reason: string
	verb?: OrchestrateVerb
	usage?: boolean
	json: boolean
}): CommandResult {
	const lines = COMMAND_MAP.orchestrate.usage
	const usage: string | readonly string[] =
		params.verb === undefined ? lines : (lines[ORCHESTRATE_VERBS.indexOf(params.verb)] as string)
	if (params.json)
		return {
			exitCode: 2,
			output: jsonOf({
				error: params.reason,
				...(params.usage === false ? {} : { usage }),
				next: null,
			}),
		}
	const shown = typeof usage === 'string' ? [usage] : usage
	return {
		exitCode: 2,
		output: textOf([
			params.reason,
			...(params.usage === false ? [] : shown.map((line) => `Usage: ${line}`)),
		]),
	}
}
