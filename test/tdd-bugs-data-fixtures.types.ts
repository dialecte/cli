/** The parts of a reader test file: its imports and the assertions its one case makes. */
export type ReaderTestParts = {
	imports: string[]
	/** Statements run before the assertions (a glob call, for one). */
	setup?: string[]
	assertions: string[]
}

/** A scratch package of the data-fixture scenarios: its root, and the exit codes of the accepts that were refused. */
export type DataFixturePackage = { root: string; refusedAccepts: number[] }
