/**
 * `dialecte lot` as a test runs it through its one async entry, `runLotCommand`: the verbs that read the cases in
 * process (`accept`, `revised`, their `--remove`) run only there. No terminal, so no question is ever asked.
 */
import { runLotCommand } from '../src/commands/lot.ts'

import type { CommandResult } from '../src/lib/command-result.types.ts'

/** The question a test never answers: `lot` asks only on a terminal, and a test runs none. */
async function neverAsked(question: { prompt: string }): Promise<string> {
	throw new Error(`lot asked a question in a test: ${question.prompt}`)
}

/** `dialecte lot <argv>` in `cwd` at `now`, through `runLotCommand`, off a terminal. */
export function lotCommand(params: {
	cwd: string
	argv: string[]
	now?: Date
}): Promise<CommandResult> {
	return runLotCommand({
		cwd: params.cwd,
		argv: params.argv,
		now: params.now,
		isTerminal: false,
		ask: neverAsked,
	})
}
