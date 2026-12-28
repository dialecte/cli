import type { Clock, ExitFact, RunObservation, VendorProfileId } from '../runner.types.ts'
import type { RunChild } from '../station/station-run.types.ts'

/** The agent's print form: a command run once with the prompt on its standard input, never a session. */
export type PrintAgent = {
	id: string
	command: string
	args: readonly string[]
	env: Readonly<Record<string, string>>
	profile: VendorProfileId
	/** The oldest version whose file tools the print words can bound. */
	minimumVersion: string
}

/** What a print run observed: the vendor's own sums, so the token parts are partial and never exact. */
export type PrintObservation = {
	via: 'print'
	sessionId?: string
	servedModels: readonly string[]
	tokens: Partial<RunObservation['tokens']>
	cost?: { amount: number; currency: string }
	resultText?: string
	isError: boolean
	subtype?: string
	exit: ExitFact
	durationMs: number
}

/** What the question of the print agent's version needs. */
export type PrintVersionQuestion = {
	agent: PrintAgent
	cwd: string
	clock: Clock
	runChild: RunChild
}
