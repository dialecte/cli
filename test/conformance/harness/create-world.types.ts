/** A scratch world a lot is played in: everything it writes is below `folder`. */
export type World = {
	folder: string
	/** The package's repository, its `main` pushed to a bare remote of the world. */
	repository: string
	/** The lot's brief, its plan beside it. */
	briefPath: string
	/** The variables every process of the world is given, over the environment it inherits. */
	environment: Readonly<Record<string, string>>
	/** The state file of the world's fake host, whose `gh` is first on the environment's PATH. */
	hostStateFile: string
}
