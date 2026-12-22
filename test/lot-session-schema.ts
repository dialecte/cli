/** The faults of a `--json` answer against a schema of `src/commands`, read when the case runs. */
import { readFileSync } from 'node:fs'

import { faultLinesOf, schemaFaultsOf } from '../src/factory/json-schema/schema-faults.ts'

import type { JsonSchema } from '../src/factory/json-schema/json-schema.types.ts'

/** The faults of `output` (parsed as JSON) against `src/commands/<name>`, beside the document itself. */
export function schemaCheckOf(params: { output: string; name: string }) {
	const schema = JSON.parse(
		readFileSync(new URL(`../src/commands/${params.name}`, import.meta.url), 'utf8'),
	) as JsonSchema
	const held: unknown = JSON.parse(params.output)
	return {
		faults: faultLinesOf({
			faults: schemaFaultsOf({ value: held, schema, schemas: { [params.name]: schema } }),
		}),
		held,
	}
}
