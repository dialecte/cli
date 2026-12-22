import type {
	JsonSchema,
	JsonSchemas,
	SchemaValueFault,
} from '../../factory/json-schema/json-schema.types.ts'

export type ReadOrchestratorRecordParams = {
	/** The JSON text of the document. */
	text: string
	/** The record's schema: one entry of `schemas`. */
	schema: JsonSchema
	/** Every schema the record's `$ref`s may name, by basename. */
	schemas: JsonSchemas
	/** The document's label in a fault: `state` or `event`. */
	root: string
}

/** One value fault of a record, with what the reader needs to word it. */
export type RecordFaultParams = {
	fault: SchemaValueFault
	/** The parsed document. */
	document: unknown
	/** The label of the record's schema in `schemas`: a missing node's `#/$defs/<name>` reads it. */
	label: string
	schemas: JsonSchemas
	root: string
}

/** A schema node and the label of the file it is read in. */
export type ExpectedTextParams = {
	node: JsonSchema
	label: string
	schemas: JsonSchemas
}
