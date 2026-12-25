import type { RunnerAttestation } from '../../factory/runner/runner-attestation.types.ts'

/** The `runner` an event carries: the attestation the runner handed in, and the start time of the writing process. */
export type RunnerRecord = RunnerAttestation & {
	/** This process's own start time, read by the cli itself; with the envelope `pid` it names the writing process. */
	processStarted: string
}
