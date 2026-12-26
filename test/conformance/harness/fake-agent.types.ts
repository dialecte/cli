import type { FakeLogEntry } from '../../../src/factory/runner/__tests__/fake-acp-script.types.ts'
import type { StationWork } from './play-walk.types.ts'

/** The fake agent of a world: what stands where a runner row's command would start a real, paid agent. */
export type FakeWorldAgent = {
	/** The folder to put on the PATH: the command of every pinned and print agent row is in it. */
	binFolder: string
	/** The folder to put after it: the same commands, each only failing, for one whose fake is gone. */
	guardFolder: string
	/**
	 * Scripts the pinned agent's next run for a station: at its prompt it writes the work's files in the folder it runs
	 * in and ends its message with the verdict line when the station takes that word. With none given it exits before
	 * it answers.
	 */
	give(params: { station: string; work: StationWork; verdict: string }): void
	/** What the pinned agent's runs logged so far, in order, kept from one station to the next. */
	log(): readonly FakeLogEntry[]
}
