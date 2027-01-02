/** The types of `dialecte orchestrate turn-input`. */
import type { MachineSeams } from '../lib/heavy/machine-load.types.ts'
import type { HostAdapter } from '../lib/host/host.types.ts'
import type { TurnText } from '../lib/orchestrator/turn-input.types.ts'

/** What `orchestrateTurnInput` takes: the handed files, the queue, the repository and what it reads through. */
export type OrchestrateTurnInputParams = {
	/** The folder the file paths are relative to. */
	cwd: string
	/** The folder of the repository, absolute. */
	root: string
	role: string
	rules: string
	arrived: string
	notes: readonly string[]
	queue: string | undefined
	host: HostAdapter
	now: Date
	machine: MachineSeams | undefined
}

/** One file to hand over: the part it is and the path given. */
export type HandedFile = { part: TurnText['part']; file: string }

/** A fault of a handed file or of the queue, as the one line of the refusal. */
export type TurnInputFault = { fault: string }
