/** The members an exported object literal or enum writes. */
export type ExportShape = {
	/** Each member by its static key, with its own shape when it is a nested object literal. */
	members: ReadonlyMap<string, ExportShape | undefined>
	/** It may hold more than it writes: a spread, a computed key, or an object its module writes to. */
	open: boolean
}

/** One member of an object literal or enum: its static key, if it has one, and the shape of a nested literal. */
export type ShapeEntry = { key: string | undefined; shape?: ExportShape }
