/** What the runner alone hands `lotStation` in process: never read from argv or a `--from` file. */
export type RunnerAttestation = {
	/** The ACP session the runner opened for this run; the call's --session must equal it. */
	session: string
	/** The pinned agent row the runner started. */
	agent: string
	/** At an end only, and required there: whose turn gave the verdict. */
	verdictFrom?: 'station' | 'outside'
}
