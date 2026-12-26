/** A verb run through the cli's own printing: `deps.out` as `printLines`, the result through `printCommandResult`. */
import { printCommandResult } from '../../lib/print/command-output.ts'
import { printLines } from '../../lib/print/print.ts'
import { runRunner } from '../runner.ts'

import { vi } from 'vitest'

import type { RunnerDeps } from '../../factory/runner/station/station-run.types.ts'

/** What a shell would read of the verb: its exit code and its two streams, whole. */
export type PrintedRun = { exitCode: number; stdout: string; stderr: string }

export async function printedRunOf(params: {
	argv: string[]
	cwd: string
	env: Record<string, string | undefined>
	deps: RunnerDeps
	/** Told each line the verb says while it runs. */
	onOut?(line: string): void
}): Promise<PrintedRun> {
	const written = { stdout: '', stderr: '' }
	const spies = (['stdout', 'stderr'] as const).map((stream) =>
		vi.spyOn(process[stream], 'write').mockImplementation((chunk) => {
			written[stream] += String(chunk)
			return true
		}),
	)
	let exitCode = 0
	try {
		const deps: RunnerDeps = {
			...params.deps,
			out: (line) => {
				printLines({ stream: 'stdout', lines: [line] })
				params.onOut?.(line)
			},
		}
		const result = await runRunner({ argv: params.argv, cwd: params.cwd, env: params.env, deps })
		await printCommandResult({
			result,
			sink: {
				setExitCode: (code) => {
					exitCode = code
				},
				flush: async () => undefined,
				write: ({ stream, text }) => {
					written[stream] += `${text}\n`
				},
				exit: () => undefined,
			},
		})
	} finally {
		for (const spy of spies) spy.mockRestore()
	}
	return { exitCode, ...written }
}
