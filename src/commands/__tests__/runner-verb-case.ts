/**
 * What the `dialecte runner` verb cases share: a verb run over a state home of the case's own, its printed lines (the
 * ones given to `deps.out` as they come, then those of the result), and the schema check of a `--json` object.
 */
import { faultLinesOf, schemaFaultsOf } from '../../factory/json-schema/schema-faults.ts'
import { defaultRunnerDeps } from '../runner-deps.ts'
import { runRunner } from '../runner.ts'
import { parsedJsonOf, runnerSchemasOf } from './runner-station-kit.ts'

import type { RunnerDeps } from '../../factory/runner/station/station-run.types.ts'

/** What a verb answered, its two channels apart: the lines given to `deps.out`, and the result it returned. */
export type VerbAnswer = { exitCode: number; printed: string[]; output: string; answer?: true }

/** Runs `dialecte runner <argv>` with `home` as the state home; `deps` changes what the verb is given. */
export async function verbOf(params: {
	argv: string[]
	home: string
	cwd: string
	env?: Record<string, string>
	invokedPath?: string
	deps?: (params: { base: RunnerDeps }) => RunnerDeps
}): Promise<VerbAnswer> {
	const printed: string[] = []
	const env = { ...process.env, XDG_STATE_HOME: params.home, ...params.env }
	const base = defaultRunnerDeps({
		env,
		cwd: params.cwd,
		out: (line) => {
			printed.push(line)
		},
	})
	const result = await runRunner({
		argv: params.argv,
		cwd: params.cwd,
		env,
		deps: params.deps?.({ base }) ?? base,
		...(params.invokedPath !== undefined && { invokedPath: params.invokedPath }),
	})
	return {
		exitCode: result.exitCode,
		printed,
		output: String(result.output),
		...(result.answer !== undefined && { answer: result.answer }),
	}
}

/** Whether a result goes to standard output: exit 0 or an answer (the one writer's rule). */
function isStandardOutput(answer: VerbAnswer): boolean {
	return answer.exitCode === 0 || answer.answer === true
}

function linesOfOutput(answer: VerbAnswer): string[] {
	return answer.output.split('\n').filter((line) => line !== '')
}

/** The exit of a verb and the lines of each stream: `deps.out` lines are standard output. */
export function shownOf(answer: VerbAnswer): {
	exitCode: number
	stdout: string[]
	stderr: string[]
} {
	const result = linesOfOutput(answer)
	return {
		exitCode: answer.exitCode,
		stdout: [...answer.printed, ...(isStandardOutput(answer) ? result : [])],
		stderr: isStandardOutput(answer) ? [] : result,
	}
}

/** The faults of a `--json` text against the runner schema; a text that is no JSON is one fault of its own. */
export function runnerFaultsOf(text: string): readonly string[] {
	const value = parsedJsonOf({ text })
	if (value === undefined) return ['not JSON']
	const schemas = runnerSchemasOf()
	const schema = schemas['runner.schema.json']
	if (schema === undefined) return ['no runner schema']
	return faultLinesOf({ faults: schemaFaultsOf({ value, schema, schemas }) })
}
