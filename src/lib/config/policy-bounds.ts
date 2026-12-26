import { PRIVATE_WORD_MASK } from '../rules/mask-private-words.constants.ts'
import { isMapping } from './config-checks.ts'
import {
	BOUND_EXPECTED,
	BOUND_KINDS,
	BOUND_NOT_PERSONAL_PROBLEM,
	BOUND_REFUSAL,
	BOUND_SHAPE_PROBLEMS,
	BOUND_UNJUDGEABLE_PROBLEM,
	BOUND_UNKNOWN_KEY_PROBLEM,
	ENVIRONMENT_FINDING_FILE,
} from './config.constants.ts'
import { CONFIG_PATH_SEPARATOR } from './set-config-value.constants.ts'
import { valueAtPath } from './value-at-path.ts'

import type {
	ConfigFinding,
	ConfigKeySpec,
	ConfigSource,
	ConfigValue,
	PolicyBoundEntry,
} from './config.types.ts'
import type { BoundKind, BoundVerdict } from './policy-bounds.types.ts'
import type { ConfigCheck } from './resolve-config.types.ts'

/** A string, number or boolean. */
function isScalar(value: unknown): value is string | number | boolean {
	return ['string', 'number', 'boolean'].includes(typeof value)
}

/** The kinds a bound holds, in `BOUND_KINDS` order. */
function kindsOf(bound: Record<string, unknown>): BoundKind[] {
	return BOUND_KINDS.filter((kind) => Object.hasOwn(bound, kind))
}

/** Whether a value holds against one kind of a shaped bound: undefined when the kind cannot judge it. */
function holdsOf(params: { kind: BoundKind; limit: unknown; value: unknown }): boolean | undefined {
	const { kind, limit, value } = params
	if (kind === 'oneOf') {
		const items = Array.isArray(value) ? value : [value]
		if (!items.every(isScalar)) return undefined
		return items.every((item) => (limit as unknown[]).includes(item))
	}
	if (typeof value !== 'number') return undefined
	return kind === 'max' ? value <= (limit as number) : value >= (limit as number)
}

/** What `bound` says of `value`; the limit is written as JSON. */
export function boundProblemOf(params: { bound: unknown; value: unknown }): BoundVerdict {
	const { value } = params
	const bound = isMapping(params.bound) ? params.bound : {}
	for (const kind of kindsOf(bound)) {
		const limit = JSON.stringify(bound[kind])
		const holds = holdsOf({ kind, limit: bound[kind], value })
		if (holds === undefined) return { verdict: 'unjudgeable', kind, limit }
		if (!holds) return { verdict: 'outside', kind, limit }
	}
	return { verdict: 'holds' }
}

/** The problem with the members of a `oneOf`, undefined when it is a non-empty list of scalars. */
function oneOfProblemOf(params: { path: string; oneOf: unknown }): string | undefined {
	const { path, oneOf } = params
	if (!Array.isArray(oneOf)) return BOUND_SHAPE_PROBLEMS.oneOfNotList.replace('{path}', path)
	if (oneOf.length === 0) return BOUND_SHAPE_PROBLEMS.oneOfEmpty.replace('{path}', path)
	if (!oneOf.every(isScalar)) return BOUND_SHAPE_PROBLEMS.oneOfItem.replace('{path}', path)
	return undefined
}

/** Why the bound of `path` is no bound (not an object, an unknown member, an empty list, `min` above `max`). */
export function boundShapeProblemOf(params: { path: string; bound: unknown }): string | undefined {
	const { path, bound } = params
	if (!isMapping(bound) || Object.keys(bound).length === 0)
		return BOUND_SHAPE_PROBLEMS.notBound.replace('{path}', path)
	const unknown = Object.keys(bound).find(
		(member) => !(BOUND_KINDS as readonly string[]).includes(member),
	)
	if (unknown !== undefined)
		return BOUND_SHAPE_PROBLEMS.unknownMember.replace('{path}', path).replace('{member}', unknown)
	for (const kind of ['max', 'min'] as const)
		if (Object.hasOwn(bound, kind) && typeof bound[kind] !== 'number')
			return BOUND_SHAPE_PROBLEMS.notNumber.replace('{path}', path).replace('{kind}', kind)
	if (typeof bound.max === 'number' && typeof bound.min === 'number' && bound.min > bound.max)
		return BOUND_SHAPE_PROBLEMS.minAboveMax.replace('{path}', path)
	return Object.hasOwn(bound, 'oneOf') ? oneOfProblemOf({ path, oneOf: bound.oneOf }) : undefined
}

/** Where a value was set, as a finding place: its file and line, or the variable (line 0). */
function placeOf(source: ConfigSource): { file: string; line: number } {
	if (source.kind === 'environment')
		return {
			file: ENVIRONMENT_FINDING_FILE.replace('{variable}', source.variable),
			line: 0,
		}
	if (source.kind === 'flag') return { file: source.flag, line: 0 }
	return { file: source.file, line: source.line }
}

/**
 * The checks of the effective values against the bounds of the keys resolved and the keys to drop (a value
 * outside its bound, a bound that cannot judge it, a bound that is no bound: fail closed). A bound on a key the
 * call's registry names that the resolution leaves out is skipped; one on a key no registry holds is a finding only.
 */
export function boundChecksOf(params: {
	values: readonly ConfigValue[]
	bounds: readonly PolicyBoundEntry[]
	keys: readonly ConfigKeySpec[]
	registry: readonly ConfigKeySpec[]
	policyFile: string
}): { checks: ConfigCheck[]; dropped: Set<string> } {
	const { values, keys, registry, policyFile } = params
	const checks: ConfigCheck[] = []
	const dropped = new Set<string>()
	function refuse(finding: ConfigFinding, key: string): void {
		checks.push({ finding, refused: true })
		dropped.add(key)
	}
	for (const entry of params.bounds) {
		const { path, bound, line } = entry
		const [top = '', ...rest] = path.split(CONFIG_PATH_SEPARATOR)
		const place = { file: policyFile, line, key: path }
		const spec = keys.find((candidate) => candidate.key === top)
		if (spec === undefined) {
			if (!registry.some((candidate) => candidate.key === top))
				checks.push({
					finding: { ...place, problem: BOUND_UNKNOWN_KEY_PROBLEM.replace('{path}', path) },
					refused: false,
				})
			continue
		}
		if (spec.layer !== 'personal') {
			const problem = BOUND_NOT_PERSONAL_PROBLEM.replace('{path}', path).replace(
				'{layer}',
				spec.layer,
			)
			checks.push({ finding: { ...place, problem }, refused: true })
			continue
		}
		const shape = boundShapeProblemOf({ path, bound })
		if (shape !== undefined) {
			refuse({ ...place, problem: shape }, top)
			continue
		}
		const effective = values.find((value) => value.key === top)
		if (effective === undefined) continue
		const found = valueAtPath({ value: effective.value, path: rest })
		if (!found.found) continue
		const verdict = boundProblemOf({ bound, value: found.value })
		if (verdict.verdict === 'holds') continue
		// the limit of a private list may hold one of its words
		const limit = spec.private ? PRIVATE_WORD_MASK : verdict.limit
		if (verdict.verdict === 'unjudgeable') {
			const problem = BOUND_UNJUDGEABLE_PROBLEM.replace('{path}', path)
				.replace('{kind}', verdict.kind)
				.replace('{limit}', limit)
				.replace('{expected}', BOUND_EXPECTED[verdict.kind])
			refuse({ ...place, problem }, top)
			continue
		}
		const problem = BOUND_REFUSAL.replace('{path}', path)
			.replace('{kind}', verdict.kind)
			.replace('{limit}', limit)
			.replace('{policyFile}', policyFile)
			.replace('{line}', String(line))
		refuse({ ...placeOf(effective.source), key: path, problem }, top)
	}
	return { checks, dropped }
}
