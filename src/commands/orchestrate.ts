import { homedir } from 'node:os'
import { resolve } from 'node:path'

import { COMMAND_MAP } from '../lib/command-map/command-map.constants.ts'
import { isFolder } from '../lib/file-system.ts'
import { createHost } from '../lib/host/select-host.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { orchestratorPaths } from '../lib/orchestrator/orchestrator-paths.ts'
import { printCommandResult } from '../lib/print/command-output.ts'
import { jsonOf, textOf } from '../lib/print/print.ts'
import { readArguments } from '../lib/review-rounds/round-arguments.ts'
import { orchestrateGather } from './orchestrate-gather.ts'
import { orchestratePersonLines } from './orchestrate-person-lines.ts'
import { orchestrateStatus } from './orchestrate-status.ts'
import {
	ORCHESTRATE_GATHER_VERB,
	ORCHESTRATE_PERSON_LINES_VERB,
	ORCHESTRATE_USAGE_REASONS,
	ORCHESTRATE_VERB_ARGUMENTS,
	ORCHESTRATE_VERBS,
} from './orchestrate.constants.ts'

import type { CommandResult } from '../lib/command-result.types.ts'
import type { RunOrchestrateParams } from './orchestrate.types.ts'

/** Print the read-only orchestrator answer with the command result's common stream and exit handling. */
export async function run(argv: string[]): Promise<void> {
	const result = runOrchestrate({
		cwd: process.cwd(),
		argv,
		environment: process.env,
		home: homedir(),
	})
	await printCommandResult({ result })
}

/** The read-only orchestrator answers: the verb is read first, then its own options. */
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
	})
	if (typeof read === 'string') return usageExit({ reason: read, verb, json })
	if (read.words.length > 0)
		return usageExit({ reason: `unknown argument ${read.words.join(' ')}`, verb, json })
	if (verb === ORCHESTRATE_PERSON_LINES_VERB) {
		const queue = read.values.get('queue')
		if (queue === undefined)
			return usageExit({ reason: ORCHESTRATE_USAGE_REASONS.queueRequired, verb, json })
		return orchestratePersonLines({ cwd: params.cwd, queue, json: read.flags.has('json') })
	}

	if (verb === ORCHESTRATE_GATHER_VERB) {
		const root = resolve(params.cwd, read.values.get('repository') ?? params.cwd)
		if (!isFolder(root))
			return usageExit({
				reason: fillMessage({
					template: ORCHESTRATE_USAGE_REASONS.notADirectory,
					values: { path: root },
				}),
				verb,
				usage: false,
				json: read.flags.has('json'),
			})
		return orchestrateGather({
			root,
			json: read.flags.has('json'),
			host: params.host ?? createHost(),
		})
	}

	const workspace = resolve(params.cwd, read.values.get('workspace') ?? params.cwd)
	let paths
	try {
		paths = orchestratorPaths({
			workspace,
			environment: params.environment,
			home: params.home,
		})
	} catch (error) {
		return usageExit({
			reason: error instanceof Error ? error.message : String(error),
			verb,
			usage: false,
			json: read.flags.has('json'),
		})
	}
	return orchestrateStatus({ paths, json: read.flags.has('json') })
}

/** Whether the word is one of the verbs. */
function isVerb(word: string): word is (typeof ORCHESTRATE_VERBS)[number] {
	return (ORCHESTRATE_VERBS as readonly string[]).includes(word)
}

function usageExit(params: {
	reason: string
	verb?: (typeof ORCHESTRATE_VERBS)[number]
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
