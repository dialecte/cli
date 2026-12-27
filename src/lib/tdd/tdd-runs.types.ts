/** One runner call of a run: its step's name, the test files it ran, whether it failed and how long it took. */
export type TddRunStep = { name: string; files: number; failed: boolean; durationMs: number }

/** What a recorded run's context holds beside its own: where each finished runner call goes. */
export type TddRunSteps = { onStep?: (step: TddRunStep) => void }

/** One `tdd red` or `tdd green` as the lot folder keeps it, in `tdd-runs/<run>.json`. No verdict reads it. */
export type TddRunRecord = {
	schema: number
	run: number
	/** The package's path from the repository top, `''` at the top. */
	package: string
	verb: 'red' | 'green'
	argv: string[]
	/** The run's start. */
	at: string
	durationMs: number
	exit: number
	steps: TddRunStep[]
	/** The whole answer of the verb, line by line. */
	output: string[]
}
