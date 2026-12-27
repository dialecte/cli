/**
 * The reads of the wiring checks: the base commit's files (one git read), the landed head's old-export files (one
 * more), the package's production predicate, and the lot folder's design source (the last recorded design's copy,
 * else the plan copy).
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { readDesignLines } from '../design/design-records.ts'
import { DESIGN_COPY_EXTENSION } from '../design/design.constants.ts'
import { CAT_FILE_HEADER_PATTERN } from '../git.constants.ts'
import { readFilesAtRevision, readGit } from '../git.ts'
import { readPackageJson } from '../package-json.ts'
import { normaliseScopeEntry } from '../store/brief-scope.ts'
import { readIdentity } from '../store/identity.ts'
import { briefEntriesOf, briefValueOf, readLotScope } from '../store/lot-records.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { declarationOrManifest, packageDeclarationAt } from '../tdd/package-declaration.ts'
import { isProductionPath, readSyncOutputs } from '../tdd/tdd-files.ts'
import { wiringFaultsOf, scopeFileOf } from './wiring-faults.ts'
import { hasWiringHeading, wiringTableOf } from './wiring-sites.ts'

import type { DesignRecordedLine } from '../design/design.types.ts'
import type { LotIdentity } from '../store/store.types.ts'
import type {
	WiringBrief,
	WiringBriefFault,
	WiringLotReads,
	WiringPaths,
	WiringRow,
	WiringSource,
} from './wiring.types.ts'

/** The texts of `files` at `commit` (a missing file reads `undefined`). */
export function readTextsAt(params: {
	root: string
	commit: string
	files: readonly string[]
}): Map<string, string> {
	return readFilesAtRevision({ root: params.root, revision: params.commit, files: params.files })
}

/**
 * The paths (relative to `root`) that `revision` holds as a tree (a folder), all asked in one `git cat-file
 * --batch-check` call; a file or an absent path is not in the set, and none is when git fails.
 */
function readTreesAtRevision(params: {
	root: string
	revision: string
	paths: readonly string[]
}): Set<string> {
	const trees = new Set<string>()
	if (params.paths.length === 0) return trees
	let output: string
	try {
		output = readGit({
			root: params.root,
			args: ['cat-file', '--batch-check'],
			input: params.paths.map((path) => `${params.revision}:./${path}\n`).join(''),
		})
	} catch {
		return trees
	}
	const lines = output.split('\n')
	params.paths.forEach((path, index) => {
		if (CAT_FILE_HEADER_PATTERN.exec(lines[index] ?? '')?.groups?.type === 'tree') trees.add(path)
	})
	return trees
}

/** The answers about the scope's files in the repository at `root`, the base being `commit`, the landed head `head`. */
export function wiringPathsOf(params: {
	root: string
	commit: string
	scope: string[]
	rows: WiringRow[]
	/** The landed head: the old-export files are read there too. */
	head?: string
}): WiringPaths {
	const { root } = params
	const oldFiles = [
		...new Set(
			params.rows.flatMap((row) =>
				row.kind === 'site' && row.oldExport ? [row.oldExport.path] : [],
			),
		),
	]
	const files = [
		...new Set([
			...params.scope.flatMap((entry) => scopeFileOf({ entry }) ?? []),
			...params.rows.flatMap((row) => (row.kind === 'site' ? [row.file] : [])),
			...oldFiles,
		]),
	]
	const atBase = readTextsAt({ root, commit: params.commit, files })
	const foldersAtBase = readTreesAtRevision({
		root,
		revision: params.commit,
		paths: params.scope.flatMap((entry) => scopeFileOf({ entry }) ?? []),
	})
	const atHead =
		params.head === undefined
			? undefined
			: readTextsAt({ root, commit: params.head, files: oldFiles })
	const declaration = declarationOrManifest({
		read: packageDeclarationAt({ root, commit: params.commit }),
		packageJson: readPackageJson(root),
	})
	const syncOutputs = readSyncOutputs(root)
	return {
		existsAtBase: (file) => atBase.has(file),
		isFolderAtBase: (path) => foldersAtBase.has(path),
		textAtBase: (file) => atBase.get(file),
		isProduction: (file) => isProductionPath({ root, file, declaration, syncOutputs }),
		...(atHead === undefined ? {} : { textAtHead: (file: string) => atHead.get(file) }),
	}
}

/**
 * The design text the lot's wiring table is read from: the last recorded design's copy (`design/<hash>.md`), else
 * the `plan.md` copy. A recorded design whose copy is gone reads as no text.
 */
export function wiringSourceOf(params: { lotFolder: string }): WiringSource {
	const { lotFolder } = params
	const planText = textOf(join(lotFolder, STORE_FILES.plan))
	const recorded = readDesignLines({ lotFolder }).filter(
		(line): line is DesignRecordedLine => line.kind === 'recorded',
	)
	const copyTexts = recorded.map((line) =>
		textOf(join(lotFolder, STORE_FILES.designCopies, `${line.hash}${DESIGN_COPY_EXTENSION}`)),
	)
	const earlierTable = [planText, ...copyTexts].some(
		(text) => text !== undefined && hasWiringHeading({ text }),
	)
	if (recorded.length === 0) return { text: planText, recorded: false, planText, earlierTable }
	return { text: copyTexts.at(-1), recorded: true, planText, earlierTable }
}

/**
 * The wiring faults of `brief` against the lot's table, read from the lot folder: its effective scope (the written
 * entries minus the dropped ones, plus what a scope change added), its base, and with `head` the landed head. A lot
 * whose source holds no table and never had one (a plan copy without the heading, no design recorded, or no copy that
 * ever held it) reads nothing; a design without the heading after the plan or an earlier design had one reads
 * the missing table.
 */
export function wiringLotFaultsOf(params: {
	lotFolder: string
	/** The brief to judge; the lot's stored one by default. */
	brief?: WiringBrief
	head?: string
}): WiringBriefFault[] {
	const { lotFolder } = params
	const identity = readIdentity({ lotFolder })
	const brief = params.brief ?? storedBriefOf({ lotFolder, feature: identity?.feature })
	if (brief === undefined) return []
	const reads = wiringLotReadsOf({ lotFolder, identity, head: params.head })
	return reads === undefined ? [] : wiringFaultsOfReads({ reads, brief })
}

/**
 * The files a lot's wiring faults are judged from, read once: undefined when the lot has no table to judge, the
 * table's own faults when it is malformed, else its rows, effective scope and the repository answers.
 */
function wiringLotReadsOf(params: {
	lotFolder: string
	identity: LotIdentity | undefined
	head?: string
}): WiringLotReads | undefined {
	const { lotFolder, identity } = params
	const source = wiringSourceOf({ lotFolder })
	if (identity === undefined || source.text === undefined) return undefined
	const hasTable = hasWiringHeading({ text: source.text })
	if (!hasTable && !(source.recorded && source.earlierTable)) return undefined
	const table = wiringTableOf({ text: source.text })
	if (table.faults.length > 0) return { faults: table.faults }
	const scope = effectiveWrittenScopeOf({ lotFolder })
	return {
		rows: table.rows,
		scope,
		paths: wiringPathsOf({
			root: identity.repository,
			commit: identity.base.commit,
			scope,
			rows: table.rows,
			head: params.head,
		}),
	}
}

/** The faults of `brief` against the reads: the table's own, else the pure judgement of its rows. */
function wiringFaultsOfReads(params: {
	reads: WiringLotReads
	brief: WiringBrief
}): WiringBriefFault[] {
	const { reads, brief } = params
	if ('faults' in reads) return reads.faults
	return wiringFaultsOf({
		rows: reads.rows,
		feature: brief.feature,
		steps: brief.steps.length,
		scope: reads.scope,
		paths: reads.paths,
		behaviours: brief.steps.map((step) => step.behaviours),
	})
}

/**
 * The lot's effective scope in the form the file check needs: the entries as written (a folder keeps its trailing
 * `/`) that the scope changes did not drop, then what they added.
 */
function effectiveWrittenScopeOf(params: { lotFolder: string }): string[] {
	const effective = readLotScope(params)
	const written = briefEntriesOf(params) ?? []
	const writtenForms = new Set(written.map(normaliseScopeEntry))
	return [
		...written.filter((entry) => effective.includes(normaliseScopeEntry(entry))),
		...effective.filter((entry) => !writtenForms.has(entry)),
	]
}

/** The lot's stored brief as the wiring checks read it: its feature and each step's behaviours. */
function storedBriefOf(params: {
	lotFolder: string
	feature: string | undefined
}): WiringBrief | undefined {
	const steps = briefValueOf({ lotFolder: params.lotFolder, field: 'steps' })
	if (params.feature === undefined || !Array.isArray(steps)) return undefined
	return {
		feature: params.feature,
		steps: steps.map(function stepOf(step: unknown) {
			const behaviours = (step as { behaviours?: unknown } | null)?.behaviours
			return {
				behaviours: Array.isArray(behaviours)
					? behaviours.filter((item): item is string => typeof item === 'string')
					: [],
			}
		}),
	}
}

/** The text of the file; undefined when it cannot be read. */
function textOf(path: string): string | undefined {
	return existsSync(path) ? readFileSync(path, 'utf8') : undefined
}

/**
 * What the new brief does to the wiring faults of the stored one, both against the same source: the faults only the
 * new brief has (a refusal) and the faults both have (a note). Nothing when either brief does not read.
 */
export function wiringBriefChangeOf(params: {
	lotFolder: string
	stored: WiringBrief | undefined
	next: WiringBrief | undefined
}): { added: WiringBriefFault[]; shared: WiringBriefFault[] } {
	const { lotFolder, stored, next } = params
	if (stored === undefined || next === undefined) return { added: [], shared: [] }
	const reads = wiringLotReadsOf({ lotFolder, identity: readIdentity({ lotFolder }) })
	if (reads === undefined) return { added: [], shared: [] }
	const before = new Set(wiringFaultsOfReads({ reads, brief: stored }).map((fault) => fault.detail))
	const after = wiringFaultsOfReads({ reads, brief: next })
	return {
		added: after.filter((fault) => !before.has(fault.detail)),
		shared: after.filter((fault) => before.has(fault.detail)),
	}
}
