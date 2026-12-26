/** The checks of the config keys: each returns what is wrong with a value, undefined when it holds. */
import { HOST_VENDOR_NAMES } from '../host/host.constants.ts'
import { TIER_NAMES, VENDOR_IDS } from '../models/model-tiers.constants.ts'
import { CONFIG_SCHEMA_KEY, OWNER_SIDES } from './config.constants.ts'

import type { ConfigFinding } from './config.types.ts'

/** True for a mapping (an object that is neither null nor a list). */
export function isMapping(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** True for a finding on a whole file (no key, or its `schema`): it refuses every key of that file (D6). */
export function isFileLevel(finding: ConfigFinding): boolean {
	return finding.key === undefined || finding.key === CONFIG_SCHEMA_KEY
}

/** Every text a decoded value holds: its strings, its mapping keys and its numbers as printed (`String(n)`). */
export function stringsOf(value: unknown): string[] {
	if (typeof value === 'string') return [value]
	if (typeof value === 'number') return [String(value)]
	if (Array.isArray(value)) return value.flatMap(stringsOf)
	if (isMapping(value))
		return Object.entries(value).flatMap(([key, inner]) => [key, ...stringsOf(inner)])
	return []
}

/** A text. */
export function stringProblem(value: unknown): string | undefined {
	return typeof value === 'string' ? undefined : 'must be a text'
}

/** The name of a known host vendor. */
export function hostVendorProblem(value: unknown): string | undefined {
	const names: readonly string[] = HOST_VENDOR_NAMES
	return (
		stringProblem(value) ??
		(names.includes(String(value))
			? undefined
			: `must be one of the known vendors: ${names.join(', ')}`)
	)
}

/** A list of texts. */
export function stringListProblem(value: unknown): string | undefined {
	return Array.isArray(value) && value.every((item) => typeof item === 'string')
		? undefined
		: 'must be a list of texts'
}

/** A mapping (its deeper shape checked by the reader of the key). */
export function mappingProblem(value: unknown): string | undefined {
	return isMapping(value) ? undefined : 'must be a mapping'
}

/** The first field of a mapping outside `allowed`, if any. */
function unknownFieldProblem(params: {
	value: Record<string, unknown>
	allowed: readonly string[]
}): string | undefined {
	const unknown = Object.keys(params.value).find((field) => !params.allowed.includes(field))
	return unknown === undefined
		? undefined
		: `has a field outside the allowed ones (${params.allowed.join(', ')})`
}

/** `{ allow?: string[], patterns?: string[] }`. */
export function referencesProblem(value: unknown): string | undefined {
	if (!isMapping(value)) return 'must be a mapping of allow and patterns'
	const unknown = unknownFieldProblem({ value, allowed: ['allow', 'patterns'] })
	if (unknown !== undefined) return unknown
	for (const field of ['allow', 'patterns']) {
		if (value[field] === undefined) continue
		const problem = stringListProblem(value[field])
		if (problem !== undefined) return `${field} ${problem}`
	}
	return undefined
}

/** `{ budget?: integer >= 1 }`. */
export function loadProblem(value: unknown): string | undefined {
	if (!isMapping(value)) return 'must be a mapping of budget'
	const unknown = unknownFieldProblem({ value, allowed: ['budget'] })
	if (unknown !== undefined) return unknown
	const budget = value.budget
	if (budget === undefined) return undefined
	return typeof budget === 'number' && Number.isInteger(budget) && budget >= 1
		? undefined
		: 'budget must be a whole number of 1 or more'
}

/** One corpus: `{ xsd: string, instances?: string }`. */
function corpusProblem(value: unknown): string | undefined {
	if (!isMapping(value)) return 'must be a mapping of xsd and instances'
	const unknown = unknownFieldProblem({ value, allowed: ['xsd', 'instances'] })
	if (unknown !== undefined) return unknown
	if (typeof value.xsd !== 'string') return 'needs xsd, the path of its XSD'
	if (value.instances !== undefined && typeof value.instances !== 'string')
		return 'instances must be a text (a folder)'
	return undefined
}

/** One tier's row: `{ model: text, effort?: text }`, the model not empty. */
function tierRowProblem(row: unknown): string | undefined {
	if (!isMapping(row)) return 'must be a mapping of model and effort'
	const unknown = unknownFieldProblem({ value: row, allowed: ['model', 'effort'] })
	if (unknown !== undefined) return unknown
	if (row.model === undefined) return 'needs model, the name of a model'
	if (typeof row.model !== 'string') return 'model must be a text'
	if (row.model === '') return 'model must not be empty'
	if (row.effort !== undefined && typeof row.effort !== 'string') return 'effort must be a text'
	return undefined
}

/** A vendor to tier to row table; a problem names known vendors and tiers only, never a value. */
export function modelsProblem(value: unknown): string | undefined {
	if (!isMapping(value)) return 'must be a mapping of vendors'
	const vendorIds: readonly string[] = VENDOR_IDS
	const tierNames: readonly string[] = TIER_NAMES
	for (const [vendor, tiers] of Object.entries(value)) {
		if (!vendorIds.includes(vendor))
			return `has a vendor outside the known ones (${VENDOR_IDS.join(', ')})`
		if (!isMapping(tiers)) return `vendor '${vendor}' must be a mapping of tiers`
		for (const [tier, row] of Object.entries(tiers)) {
			if (!tierNames.includes(tier))
				return `vendor '${vendor}' has a tier outside the known ones (${TIER_NAMES.join(', ')})`
			const problem = tierRowProblem(row)
			if (problem !== undefined) return `tier '${vendor}.${tier}' ${problem}`
		}
	}
	return undefined
}

/** A mapping of corpus names to corpora. */
export function corporaProblem(value: unknown): string | undefined {
	if (!isMapping(value)) return 'must be a mapping of corpus names'
	for (const [name, corpus] of Object.entries(value)) {
		const problem = corpusProblem(corpus)
		if (problem !== undefined) return `corpus '${name}' ${problem}`
	}
	return undefined
}

/** What is wrong with one owner entry `{ owner: text, side?: 'read' | 'write' }`, undefined when it holds. */
function ownerEntryProblem(entry: unknown): string | undefined {
	if (!isMapping(entry)) return 'must be a mapping of owner and side'
	const unknown = unknownFieldProblem({ value: entry, allowed: ['owner', 'side'] })
	if (unknown !== undefined) return unknown
	if (typeof entry.owner !== 'string') return 'owner must be a text'
	if (entry.side !== undefined && !OWNER_SIDES.includes(String(entry.side)))
		return `side must be one of: ${OWNER_SIDES.join(', ')}`
	return undefined
}

/** The owner table of the hot files: a glob to `{ owner, side? }`. */
export function ownerTableProblem(value: unknown): string | undefined {
	if (!isMapping(value)) return 'must be a mapping of globs to owners'
	for (const [glob, entry] of Object.entries(value)) {
		const problem = ownerEntryProblem(entry)
		if (problem !== undefined) return `'${glob}' ${problem}`
	}
	return undefined
}
