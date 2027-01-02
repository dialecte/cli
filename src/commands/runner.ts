import { DIALECTE_RUNNER_AGENT_ENV } from '../factory/runner/station/run-station.constants.ts'
import { stationRefusalOf } from '../factory/runner/station/station-refusal.ts'
import { floorRefusalResultOf } from '../lib/cli-floor/cli-floor.ts'
import { COMMAND_MAP } from '../lib/command-map/command-map.constants.ts'
import { commandSurfaceOf } from '../lib/command-map/command-surface.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { printCommandResult } from '../lib/print/command-output.ts'
import { printLines, textOf } from '../lib/print/print.ts'
import { attachVerb } from './runner-attach.ts'
import { defaultRunnerDeps } from './runner-deps.ts'
import { judgeVerb } from './runner-judge.ts'
import { listVerb } from './runner-list.ts'
import { refusedOf } from './runner-render.ts'
import { runVerb } from './runner-run.ts'
import { frameVerb } from './runner-send.ts'
import {
	RUNNER_DECISIONS,
	RUNNER_FALLBACK_FLAG,
	RUNNER_FALLBACK_PRINT,
	RUNNER_FLAG_PREFIX,
	RUNNER_JSON_FLAG,
	RUNNER_USAGE_FAULTS,
	RUNNER_VERB_WORDS,
} from './runner.constants.ts'

import type { CommandResult } from '../lib/command-result.types.ts'
import type { RunnerCall, RunnerFallback, RunRunnerParams } from './runner.types.ts'

/** The verb: reads the words, runs `runRunner`, prints its result. */
export async function run(argv: string[]): Promise<void> {
	const result = await runRunner({ argv, cwd: process.cwd(), env: process.env })
	await printCommandResult({ result })
}

/** The runner verbs the command map lists. */
function verbsOf(): readonly string[] {
	return commandSurfaceOf({ name: 'runner', entry: COMMAND_MAP.runner }).verbs
}

/** A usage fault as a result: exit 2. */
function faultOf(params: { template: string; values: Record<string, string> }): CommandResult {
	return { exitCode: 2, output: textOf([fillMessage(params)]) }
}

/** What the command map says a verb takes: the words of its usage line after the verb. */
function usageOf(params: { verb: string }): string {
	const prefix = `dialecte runner ${params.verb} `
	const line = COMMAND_MAP.runner.usage.find((usage) => usage.startsWith(prefix))
	return line === undefined ? '' : line.slice(prefix.length)
}

/** Whether the words after a verb are the ones it takes. */
function isWellFormed(params: { verb: keyof typeof RUNNER_VERB_WORDS; words: string[] }): boolean {
	const { verb, words } = params
	if (words.length !== RUNNER_VERB_WORDS[verb]) return false
	return verb !== 'answer' || (RUNNER_DECISIONS as readonly string[]).includes(words[2] ?? '')
}

/** The verb that answers a call. */
function dispatched(params: {
	verb: keyof typeof RUNNER_VERB_WORDS
	call: RunnerCall
}): Promise<CommandResult> {
	const { verb, call } = params
	if (verb === 'run') return runVerb(call)
	if (verb === 'list') return listVerb(call)
	if (verb === 'attach') return attachVerb(call)
	if (verb === 'judge') return judgeVerb(call)
	return frameVerb({ ...call, verb })
}

function isVerb(word: string): word is keyof typeof RUNNER_VERB_WORDS {
	return verbsOf().includes(word)
}

/** `--fallback print` taken out of the words of `run`, the one verb that takes it. */
function fallbackOf(params: { verb: string; words: string[] }): {
	words: string[]
	fallback: RunnerFallback
} {
	const { verb, words } = params
	const at = words.indexOf(RUNNER_FALLBACK_FLAG)
	if (verb !== 'run' || at < 0 || words[at + 1] !== RUNNER_FALLBACK_PRINT) {
		return { words, fallback: 'none' }
	}
	return {
		words: words.filter((_, index) => index !== at && index !== at + 1),
		fallback: RUNNER_FALLBACK_PRINT,
	}
}

/**
 * `dialecte runner <verb> ...` as a result. `run` and `judge`, which write records, are refused from a linked
 * worktree of the repository they are about as `lot` is; every verb is refused inside a runner agent.
 */
export async function runRunner(params: RunRunnerParams): Promise<CommandResult> {
	const { argv, cwd, env } = params
	const [verb, ...rest] = argv
	const verbs = verbsOf().join(', ')
	if (verb === undefined) {
		return faultOf({ template: RUNNER_USAGE_FAULTS.noVerb, values: { verbs } })
	}
	if (!isVerb(verb)) {
		return faultOf({ template: RUNNER_USAGE_FAULTS.unknownVerb, values: { word: verb, verbs } })
	}
	const json = rest.includes(RUNNER_JSON_FLAG)
	const given = rest.filter((word) => word !== RUNNER_JSON_FLAG)
	const { words, fallback } = fallbackOf({ verb, words: given })
	const unknownFlag = words.some((word) => word.startsWith(RUNNER_FLAG_PREFIX))
	if (unknownFlag || !isWellFormed({ verb, words })) {
		return faultOf({
			template: RUNNER_USAGE_FAULTS.verbUsage,
			values: { verb, usage: usageOf({ verb }) },
		})
	}
	if (verb === 'run' || verb === 'judge') {
		const floor = floorRefusalResultOf({
			cwd,
			argv,
			command: 'runner',
			invokedPath: params.invokedPath ?? process.argv[1],
		})
		if (floor !== undefined) return floor
	}
	if (env[DIALECTE_RUNNER_AGENT_ENV] === '1') {
		return refusedOf({
			refusal: stationRefusalOf({ refusal: 'answer-from-agent', values: {} }),
			json,
		})
	}
	const deps =
		params.deps ??
		defaultRunnerDeps({
			env,
			cwd,
			out: (line) => printLines({ stream: 'stdout', lines: [line] }),
		})
	return await dispatched({ verb, call: { words, json, fallback, cwd, deps } })
}
