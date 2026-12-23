import { createSettingsWorkspace } from '../src/lib/config/__tests__/settings-workspace.ts'
/** The helpers of the `config` tests: the call of `runConfig` on a workspace, its answers and the output an action leaves. */
import { HOST_PLATFORM } from './config-workspace.constants.ts'

import type { RunConfigParams } from '../src/commands/config.types.ts'
import type { CommandResult } from '../src/lib/command-result.types.ts'
import type {
	SettingsWorkspace,
	SettingsWorkspaceParams,
} from '../src/lib/config/__tests__/settings-workspace.types.ts'
import type { CapturedOutput, ConfigCallParams } from './config-call.types.ts'

/** What `runConfig` is called with on a workspace: on the host platform unless the case says another machine. */
export function callOf(params: ConfigCallParams): RunConfigParams {
	const { workspace } = params
	return {
		cwd: params.cwd ?? workspace.root,
		argv: params.argv,
		environment: params.environment ?? workspace.environment,
		platform: params.platform ?? HOST_PLATFORM,
		home: workspace.home,
	}
}

/** The exit code and the printed lines of an answer. */
export function answerOf(result: CommandResult): { exitCode: number; lines: string[] } {
	return { exitCode: result.exitCode, lines: result.output.split('\n') }
}

/** The exit code and the JSON an answer printed. */
// dialecte-allow duplicate-read: it parses the JSON a call printed; the production jsonAnswer builds that output
export function jsonAnswerOf(result: CommandResult): { exitCode: number; json: unknown } {
	return { exitCode: result.exitCode, json: JSON.parse(result.output) }
}

/** A scratch repository holding the settings files of `params`; its local file is ignored unless the case says otherwise. */
export function createSetWorkspace(params: SettingsWorkspaceParams = {}): SettingsWorkspace {
	return createSettingsWorkspace({ ignored: true, ...params })
}

/** Runs `action` with the process warnings and the standard error writes captured; a throw is named, not rethrown. */
export async function outputOf<Result>(action: () => Result): Promise<CapturedOutput<Result>> {
	const warnings: string[] = []
	const stderr: string[] = []
	const originalWrite = process.stderr.write.bind(process.stderr)
	function collectWarning(warning: Error): void {
		warnings.push(`${warning.name}: ${warning.message}`)
	}
	function collectWrite(chunk: string | Uint8Array): boolean {
		stderr.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'))
		return true
	}
	process.on('warning', collectWarning)
	process.stderr.write = collectWrite as typeof process.stderr.write
	try {
		const outcome = settled(action)
		await new Promise<void>((resolve) => setImmediate(resolve))
		return { outcome, warnings, stderr }
	} finally {
		process.stderr.write = originalWrite
		process.off('warning', collectWarning)
	}
}

/** The action's result, or the name of what it threw. */
function settled<Result>(action: () => Result): CapturedOutput<Result>['outcome'] {
	try {
		return { result: action() }
	} catch (error) {
		return { thrown: error instanceof Error ? error.name : String(error) }
	}
}
