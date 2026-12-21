/** What a specifier is to the factory boundary: allowed, inside the factory, or a crossing to `target`. */
export type Classification =
	| { kind: 'allowed' }
	| { kind: 'internal' }
	| { kind: 'crossing'; target: string }

/** One specifier a source text names: `typesReference` is a triple-slash `types` directive. */
export type SpecifierRead = {
	specifier: string
	typesReference: boolean
}

/** A source text of one import channel, and what its only specifier must classify as. */
export type ScanSample = {
	channel: string
	text: string
	expected: Classification
}

/** The package facts a classification needs: its own name and every declared package. */
export type ScanManifest = {
	name: string
	declared: ReadonlySet<string>
}

/** The crossing report: modules reached but not listed, listed but not reached, and samples read wrongly. */
export type CrossingReport = {
	unlisted: string[]
	stale: string[]
	scannerMisses: string[]
}
