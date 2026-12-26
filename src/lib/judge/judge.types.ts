/** What the sources of a cli are: their commit, and whether they hold more than that commit. */
export type SourceFacts = {
	/** HEAD of the sources' checkout; null when git cannot answer. */
	commit: string | null
	dirty: boolean
}

/** The build that judged a receipt: the source the running cli was built from. */
export type Judge = SourceFacts & {
	/** The record version the judge writes. */
	version: number
	/** A built cli, or one run from its sources. */
	from: 'build' | 'source'
}

declare global {
	/** The facts `tsup.config.ts` stamps into a build; not defined in a run from the sources. */
	const DIALECTE_BUILD: SourceFacts | undefined
}
