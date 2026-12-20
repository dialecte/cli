import { isRecord } from '../../lib/knowledge/ask/read-report-fields.ts'
import { refusalOf } from './refusal.ts'
import {
	AGENT_CAPABILITY_NAMES,
	PINNED_AGENT_KEYS,
	PINNED_AGENT_SCHEMA_VERSION,
	VENDOR_PROFILE_IDS,
} from './runner.constants.ts'

import type { PinnedAgent, RunnerRefusal } from './runner.types.ts'

/** Read one row from parsed JSON: schema-checked, unknown keys refused, pure. */
export function parsePinnedAgent(params: { value: unknown }): PinnedAgent | RunnerRefusal {
	const { value } = params
	if (!isRecord(value))
		return refusalOf({ refusal: 'row-invalid', detail: 'the row is not an object' })

	const unknownKeys = Object.keys(value).filter(function isUnlisted(key) {
		return !(PINNED_AGENT_KEYS as readonly string[]).includes(key)
	})
	if (unknownKeys.length > 0)
		return refusalOf({ refusal: 'unknown-key', detail: unknownKeys.join(', ') })

	if ('schema' in value && value.schema !== PINNED_AGENT_SCHEMA_VERSION)
		return refusalOf({ refusal: 'schema-unknown', detail: String(value.schema) })

	if (
		typeof value.profile === 'string' &&
		!(VENDOR_PROFILE_IDS as readonly string[]).includes(value.profile)
	)
		return refusalOf({ refusal: 'unknown-profile', detail: value.profile })

	const fault = rowFaultOf({ row: value })
	if (fault !== undefined) return refusalOf({ refusal: 'row-invalid', detail: fault })
	return value as unknown as PinnedAgent
}

/** The first key missing or of the wrong type or value, named; `undefined` when the row holds up. */
function rowFaultOf(params: { row: Record<string, unknown> }): string | undefined {
	const { row } = params
	const missing = PINNED_AGENT_KEYS.find(function isMissing(key) {
		return !(key in row)
	})
	if (missing !== undefined) return `${missing} is missing`

	for (const key of ['id', 'command', 'adapterVersion'] as const)
		if (!isFilledString(row[key])) return `${key} is not a non-empty string`
	if (!isString(row.profile)) return 'profile is not a string'
	if (!isStringArray(row.args)) return 'args is not a list of strings'
	if (!isRecord(row.env) || !Object.values(row.env).every(isString))
		return 'env is not a map of strings'
	if (!Number.isInteger(row.protocolVersion) || (row.protocolVersion as number) < 1)
		return 'protocolVersion is not a positive integer'
	if (!isStringArray(row.expects)) return 'expects is not a list of strings'
	const unknownExpectation = row.expects.find(function isUnknown(name) {
		return !(AGENT_CAPABILITY_NAMES as readonly string[]).includes(name)
	})
	if (unknownExpectation !== undefined) return `expects names ${unknownExpectation}`
	return undefined
}

function isString(value: unknown): value is string {
	return typeof value === 'string'
}

function isFilledString(value: unknown): value is string {
	return isString(value) && value.length > 0
}

function isStringArray(value: unknown): value is string[] {
	return Array.isArray(value) && value.every(isString)
}
