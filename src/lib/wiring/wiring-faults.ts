/** The faults of the rows a brief takes (WIRING-1 D2, the applying and `none` checks): pure, nothing is read here. */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { isInsideEntry, normaliseScopeEntry } from '../store/brief-scope.ts'
import {
	BEHAVIOURS_MAX,
	GLOB_CHARACTER_PATTERN,
	TRAILING_SEPARATORS,
} from '../store/brief.constants.ts'
import {
	declarationSpanOf,
	importsNameFrom,
	referencesName,
	stillExports,
} from './wiring-source-text.ts'
import {
	WIRING_BRIEF_TEXTS,
	WIRING_HEAD_TEXTS,
	WIRING_HEADING,
	WIRING_OUT,
	WIRING_TEXTS,
	WIRING_TYPED_FILE_PATTERN,
} from './wiring.constants.ts'

import type {
	WiringBriefFault,
	WiringNoneRow,
	WiringPaths,
	WiringRow,
	WiringSiteRow,
	WiringStepRow,
} from './wiring.types.ts'

/**
 * The faults of the rows a brief takes, in order: a step past the brief's count; no row at all for this brief; a
 * `none` row its scope disproves; a step site not declared at the base or outside the scope; a `row` site no
 * behaviour of its step binds alone. A row past the step count gets its one fault and no more. A table with no row applying to the brief stops at that one fault.
 */
export function wiringFaultsOf(params: {
	rows: WiringRow[]
	feature: string
	steps: number
	scope: string[]
	paths: WiringPaths
	/** The behaviours of each step, in brief order. */
	behaviours: string[][]
}): WiringBriefFault[] {
	const { rows, feature, steps, scope, paths, behaviours } = params
	const taken = rows.filter((row) => row.kind === 'none' || isOfFeature({ row, feature }))
	if (taken.length === 0)
		return [
			{
				detail: fillMessage({
					template: WIRING_BRIEF_TEXTS.tableMissing,
					values: { heading: WIRING_HEADING },
				}),
			},
		]
	return [
		...duplicateFaultsOf({ taken }),
		...taken.flatMap(function faultsOfRow(row) {
			return row.kind === 'none'
				? noneFaultsOf({ row, scope, paths })
				: faultsOfSiteRow({ row, taken, steps, scope, paths, behaviours })
		}),
	]
}

/**
 * A site written twice for one resolved step (`N` and `<feature>:N` both mean step N): the parser cannot see it, it has
 * no feature. A pair with the same raw step cell is already a table fault, and the table is dropped then.
 */
function duplicateFaultsOf(params: { taken: WiringRow[] }): WiringBriefFault[] {
	const firstLineOf = new Map<string, number>()
	return params.taken.flatMap(function duplicateOf(row): WiringBriefFault[] {
		if (row.kind !== 'site' || row.step.target === WIRING_OUT) return []
		const key = `${row.step.target}\u0000${row.site}`
		const first = firstLineOf.get(key)
		if (first === undefined) {
			firstLineOf.set(key, row.line)
			return []
		}
		return [
			{
				detail: fillMessage({
					template: WIRING_TEXTS.duplicate,
					values: {
						first: String(first),
						line: String(row.line),
						site: row.site,
						step: String(row.step.target),
					},
				}),
			},
		]
	})
}

/** The faults of a site row; the compile checks wait for a row whose site checks hold. */
function faultsOfSiteRow(params: {
	row: WiringSiteRow
	taken: WiringRow[]
	steps: number
	scope: string[]
	paths: WiringPaths
	behaviours: string[][]
}): WiringBriefFault[] {
	const { row, taken, steps, scope, paths, behaviours } = params
	const siteFaults = siteFaultsOf({ row, steps, scope, paths })
	return [
		...pastCountFaultsOf({ row, steps }),
		...siteFaults,
		...boundFaultsOf({ row, taken, steps, behaviours }),
		...(siteFaults.length === 0 ? compileFaultsOf({ row, steps, paths }) : []),
	]
}

/**
 * The file a scope entry names; undefined for a folder (trailing `/`) or a glob, which cannot be judged. A bare entry
 * may still be a folder at the base: the caller asks the base (`isFolderAtBase`).
 */
export function scopeFileOf(params: { entry: string }): string | undefined {
	const { entry } = params
	const normalised = normaliseScopeEntry(entry)
	return TRAILING_SEPARATORS.test(entry) || GLOB_CHARACTER_PATTERN.test(normalised)
		? undefined
		: normalised
}

/** Whether a site row's step is bare or qualified with the brief's feature. */
function isOfFeature(params: { row: WiringSiteRow | WiringNoneRow; feature: string }): boolean {
	const { row, feature } = params
	return row.kind === 'site' && (row.step.feature === undefined || row.step.feature === feature)
}

/** A step number past the brief's count; an `out` row is no step site. */
function pastCountFaultsOf(params: { row: WiringRow; steps: number }): WiringBriefFault[] {
	const { row, steps } = params
	if (row.kind !== 'site' || row.step.target === WIRING_OUT || row.step.target <= steps) return []
	return [
		{
			detail: fillMessage({
				template: WIRING_BRIEF_TEXTS.pastCount,
				values: {
					line: String(row.line),
					site: row.site,
					step: String(row.step.target),
					count: String(steps),
				},
			}),
		},
	]
}

/** The scope entries a `none` row's reason does not hold: each a fault naming the entry as the scope writes it. */
function noneFaultsOf(params: {
	row: WiringNoneRow
	scope: string[]
	paths: WiringPaths
}): WiringBriefFault[] {
	const { row, paths } = params
	return params.scope.flatMap(function faultOfEntry(entry): WiringBriefFault[] {
		const named = scopeFileOf({ entry })
		const file = named !== undefined && paths.isFolderAtBase(named) ? undefined : named
		const template = noneTemplateOf({ reason: row.reason, file, paths })
		if (template === undefined) return []
		return [
			{
				detail: fillMessage({
					template,
					values: { line: String(row.line), reason: row.reason, entry },
				}),
			},
		]
	})
}

/** The template of the fault an entry makes against a reason; undefined when the entry holds the reason. */
function noneTemplateOf(params: {
	reason: WiringNoneRow['reason']
	file: string | undefined
	paths: WiringPaths
}): string | undefined {
	const { reason, file, paths } = params
	if (file === undefined) return WIRING_BRIEF_TEXTS.noneUnproved
	if (!paths.isProduction(file)) return undefined
	if (reason === 'no production path') return WIRING_BRIEF_TEXTS.noneProduction
	return paths.existsAtBase(file) ? WIRING_BRIEF_TEXTS.noneExisting : undefined
}

/** A site row on a step of the brief (not `out`, not past the count): the rows the site checks apply to. */
function isStepSite(params: {
	row: WiringRow
	steps: number
}): params is { row: WiringStepRow; steps: number } {
	const { row, steps } = params
	return row.kind === 'site' && row.step.target !== WIRING_OUT && row.step.target <= steps
}

/** The step site's file not declaring the site at the base, then a file of the row outside the scope. */
function siteFaultsOf(params: {
	row: WiringSiteRow
	steps: number
	scope: string[]
	paths: WiringPaths
}): WiringBriefFault[] {
	const { row, scope, paths } = params
	if (!isStepSite({ row, steps: params.steps })) return []
	const values = {
		line: String(row.line),
		site: row.site,
		step: String(row.step.target),
		file: row.file,
	}
	const text = paths.textAtBase(row.file)
	const declared = text !== undefined && declarationSpanOf({ text, name: row.site }) !== undefined
	const notAtBase = declared
		? []
		: [{ detail: fillMessage({ template: WIRING_BRIEF_TEXTS.notAtBase, values }) }]
	const outside = isInScope({ file: row.file, scope })
		? []
		: [
				{
					detail: fillMessage({ template: WIRING_BRIEF_TEXTS.outsideScope, values }),
					kind: 'outside-scope' as const,
					values,
				},
			]
	const old = row.oldExport
	const outsideOld =
		old === undefined || isInScope({ file: old.path, scope })
			? []
			: [
					{
						detail: fillMessage({
							template: WIRING_BRIEF_TEXTS.outsideScopeOld,
							values: { ...values, file: old.path, name: old.name },
						}),
						kind: 'outside-scope' as const,
						values: { ...values, file: old.path, name: old.name },
					},
				]
	return [...notAtBase, ...outside, ...outsideOld]
}

/** Whether a scope entry (a file, a folder with a trailing `/`, or a glob) holds the file. */
function isInScope(params: { file: string; scope: string[] }): boolean {
	return params.scope.some((entry) =>
		isInsideEntry({ path: params.file, entry: normaliseScopeEntry(entry) }),
	)
}

/**
 * A `row` site is bound by a behaviour of its step that holds `` `Site` `` and no other row site of that step. With
 * none: `unbound`; with only behaviours naming it beside another site: `shared-behaviour`, naming every site.
 */
function boundFaultsOf(params: {
	row: WiringSiteRow
	taken: WiringRow[]
	steps: number
	behaviours: string[][]
}): WiringBriefFault[] {
	const { row, steps } = params
	if (!isStepSite({ row, steps }) || row.bound !== 'row') return []
	const index = (row.step.target as number) - 1
	const sites = [
		...new Set(
			params.taken.flatMap((other) =>
				other.kind === 'site' && other.bound === 'row' && other.step.target === row.step.target
					? [other.site]
					: [],
			),
		),
	]
	const named = (params.behaviours[index] ?? []).filter((behaviour) =>
		holds({ behaviour, site: row.site }),
	)
	const sharing = named.map((behaviour) =>
		sites.filter((site) => site !== row.site && holds({ behaviour, site })),
	)
	if (named.length > 0 && sharing.some((others) => others.length === 0)) return []
	const values = {
		line: String(row.line),
		site: row.site,
		file: row.file,
		step: String(row.step.target),
		others: [...new Set(sharing.flat())].map((site) => `\`${site}\``).join(', '),
	}
	const template = named.length === 0 ? WIRING_BRIEF_TEXTS.unbound : WIRING_BRIEF_TEXTS.shared
	return [
		{
			detail: fillMessage({ template, values }),
			step: index,
			kind: named.length === 0 ? 'unbound' : 'shared-behaviour',
			values,
			full: (params.behaviours[index] ?? []).length >= BEHAVIOURS_MAX,
		},
	]
}

/** Whether the behaviour holds the site in backticks. */
function holds(params: { behaviour: string; site: string }): boolean {
	return params.behaviour.includes(`\`${params.site}\``)
}

/**
 * A `compile` site is bound by its old export: the old file is typed and declares the name at the base, and the site
 * is linked to it (the site is the old declaration, or its declaration uses the name from the old file).
 */
function compileFaultsOf(params: {
	row: WiringSiteRow
	steps: number
	paths: WiringPaths
}): WiringBriefFault[] {
	const { row, steps, paths } = params
	const old = row.oldExport
	if (!isStepSite({ row, steps }) || row.bound !== 'compile' || old === undefined) return []
	const index = (row.step.target as number) - 1
	const oldText = paths.textAtBase(old.path)
	const values = {
		line: String(row.line),
		site: row.site,
		file: row.file,
		step: String(row.step.target),
		name: old.name,
		oldFile: old.path,
	}
	if (
		!WIRING_TYPED_FILE_PATTERN.test(old.path) ||
		oldText === undefined ||
		declarationSpanOf({ text: oldText, name: old.name }) === undefined
	)
		return [
			{
				detail: fillMessage({
					template: WIRING_BRIEF_TEXTS.oldNotAtBase,
					values: { ...values, file: old.path },
				}),
				step: index,
			},
		]
	if (!isLinked({ row, old, paths }))
		return [
			{
				detail: fillMessage({ template: WIRING_BRIEF_TEXTS.compileUnlinked, values }),
				step: index,
			},
		]
	return stillExportedFaultsOf({ values, index, paths })
}

/** With the head read: the old export still declared or exported there (a file absent at the head reads as gone). */
function stillExportedFaultsOf(params: {
	values: Record<string, string>
	index: number
	paths: WiringPaths
}): WiringBriefFault[] {
	const { values, index, paths } = params
	if (paths.textAtHead === undefined) return []
	const text = paths.textAtHead(values.oldFile)
	if (text === undefined || !stillExports({ text, name: values.name })) return []
	return [
		{
			detail: fillMessage({ template: WIRING_HEAD_TEXTS.oldStillExported, values }),
			step: index,
			kind: 'old-still-exported',
			values,
		},
	]
}

/** The site is the old declaration itself, or its declaration uses the name and its file is the old file or imports it. */
function isLinked(params: {
	row: WiringSiteRow
	old: { name: string; path: string }
	paths: WiringPaths
}): boolean {
	const { row, old, paths } = params
	if (row.site === old.name && row.file === old.path) return true
	const text = paths.textAtBase(row.file)
	const span = text === undefined ? undefined : declarationSpanOf({ text, name: row.site })
	if (text === undefined || span === undefined || !referencesName({ span, name: old.name }))
		return false
	return (
		row.file === old.path ||
		importsNameFrom({ text, file: row.file, name: old.name, from: old.path })
	)
}
