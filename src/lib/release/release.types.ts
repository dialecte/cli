/** A dependency a published package cannot carry: it names a folder on the publisher's machine. */
export type LocalDependency = {
	/** The package.json field that holds it (`dependencies`, `devDependencies`...). */
	field: string
	name: string
	/** The spec as written (`file:../core`). */
	spec: string
}

/** Two schema files with one basename: their paths under the root in code-unit order, and the refusal naming both. */
export type SchemaClash = { first: string; second: string; text: string }
