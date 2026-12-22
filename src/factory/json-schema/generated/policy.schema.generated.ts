// Generated from policy.schema.json by npm run schema:generate. Do not edit.

export type Policy = {
	schema: 1
	settings?: {
		hotFileOwners?: {
			readonly [key: string]: {
				owner: string
				side?: 'read' | 'write'
			}
		}
	}
	bounds?: {
		readonly [key: string]: {
			max?: number
			min?: number
			oneOf?: readonly (string | number | boolean)[]
		}
	}
}
