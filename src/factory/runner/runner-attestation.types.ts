/** What the runner alone hands `lotStation` in process: never read from argv or a `--from` file. */
export type RunnerAttestation = {
	/** The ACP session the runner opened for this run; a start's --session must equal it, and an end's when given. */
	session: string
	/** The pinned agent row the runner started. */
	agent: string
	/** At an end only, and required there: whose turn gave the verdict. */
	verdictFrom?: 'station' | 'outside'
	/** At an end only: how many prompts, answers and cancels readers of the relay sent. */
	outside?: { prompts: number; answers: number; cancels: number }
	/** At an end only: `atLeast` when the run or a turn of it was cut short, or a turn left out a usage part. */
	tokenExactness?: 'exact' | 'atLeast'
}
