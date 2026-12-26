import type { FakeWorldAgent } from './fake-agent.types.ts'

/** A scratch world a lot is played in: everything it writes is below `folder`. */
export type World = {
	folder: string
	/** The package's repository, its `main` pushed to a bare remote of the world. */
	repository: string
	/** The lot's brief, its plan beside it. */
	briefPath: string
	/**
	 * The variables every process of the world is given, over the environment it inherits. On its PATH, before the
	 * machine's own folders: the fake host, then the fake of every agent command and the failing guard behind it.
	 */
	environment: Readonly<Record<string, string>>
	/** The state file of the world's fake host, whose `gh` is first on the environment's PATH. */
	hostStateFile: string
}

/** A world as `createWorld` makes it, with the fake agent on its PATH. */
export type CreatedWorld = World & { fakeAgent: FakeWorldAgent }
