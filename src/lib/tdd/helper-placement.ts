import { posix, sep } from 'node:path'

import {
	DECLARATION_FILE_PATTERN,
	MISPLACED_HELPER_LINE,
	MISPLACED_HELPER_ROUTE,
	MISPLACED_HELPER_SUMMARY,
	TEST_RUNNER_MODULES,
} from './helper-placement.constants.ts'
import { isPackageTestCode, isProductionPath, isTestCode, productionFolderOf } from './tdd-files.ts'
import {
	SOURCE_FILE_PATTERN,
	VITE_CONFIG_FILE_PATTERN,
	VITEST_CONFIG_FILE_PATTERN,
} from './tdd.constants.ts'
import { presentTextOf } from './test-code-presence.ts'
import { moduleSpecifiers } from './test-source.ts'

import type {
	Candidate,
	MisplacedHelper,
	MisplacedHelperQuery,
	NamedImport,
} from './helper-placement.types.ts'

/**
 * The lot-added source files outside a test folder that import a test runner module or test code, directly or through
 * another such file, and that no recorded production state holds; sorted by path.
 *
 * @intent name test code a red would hold as production, before anything is recorded
 * @internal
 */
export function listMisplacedHelpers(params: MisplacedHelperQuery): MisplacedHelper[] {
	const candidates = candidatesOf(params)
	const named = namedOf({ candidates, query: params })
	if (named.size === 0) return []
	const held = heldFilesOf(params)
	const own = productionOwnOf({ query: params, candidates, named, held })
	return [...named]
		.filter(([file]) => !own.has(file) && !held.has(file))
		.map(([file, through]) => ({ file, through }))
		.sort((left, right) => (left.file < right.file ? -1 : left.file > right.file ? 1 : 0))
}

/**
 * The refusal lines for the named files: the summary, one line per file in the given order, the route.
 *
 * @intent say once what a red refuses and the move that costs nothing
 * @internal
 */
export function misplacedHelperLinesOf(params: { helpers: MisplacedHelper[] }): string[] {
	const { helpers } = params
	return [
		MISPLACED_HELPER_SUMMARY.replace('{count}', String(helpers.length)),
		...helpers.map((helper) =>
			MISPLACED_HELPER_LINE.replace('{file}', helper.file).replace('{through}', helper.through),
		),
		MISPLACED_HELPER_ROUTE,
	]
}

function candidatesOf(query: MisplacedHelperQuery): Candidate[] {
	return [...query.presence.paths]
		.filter(([file, path]) => path.state === 'added' && isCandidatePath({ query, file }))
		.map(([file]) => ({ file, imports: importsOf({ query, file }) }))
}

function isCandidatePath(params: { query: MisplacedHelperQuery; file: string }): boolean {
	const { query, file } = params
	const base = file.slice(file.lastIndexOf('/') + 1)
	return (
		SOURCE_FILE_PATTERN.test(file) &&
		!DECLARATION_FILE_PATTERN.test(file) &&
		isProductionPath({ ...query, file }) &&
		!isTestCode(file) &&
		productionFolderOf({ file, declaration: query.declaration }) === undefined &&
		!query.resolveModule.setupFiles.includes(file) &&
		!query.resolveModule.globalSetupFiles.includes(file) &&
		!VITEST_CONFIG_FILE_PATTERN.test(base) &&
		!VITE_CONFIG_FILE_PATTERN.test(base)
	)
}

function importsOf(params: { query: MisplacedHelperQuery; file: string }): NamedImport[] {
	const { query, file } = params
	const text = presentTextOf({ root: query.root, presence: query.presence, file })
	if (text === undefined) return []
	return moduleSpecifiers({ text, file }).map((specifier) => {
		const resolution = query.resolveModule({ specifier, from: file })
		return resolution.kind === 'local'
			? { specifier, target: resolution.file.split(sep).join(posix.sep) }
			: { specifier }
	})
}

function isSeed(params: { query: MisplacedHelperQuery; found: NamedImport }): boolean {
	const { query, found } = params
	if (TEST_RUNNER_MODULES.includes(found.specifier)) return true
	return (
		found.target !== undefined &&
		isPackageTestCode({
			root: query.root,
			file: found.target,
			declaration: query.declaration,
		})
	)
}

/** The named files with the specifier that names them: the seeds, then the files importing a named one, to a fixpoint. */
function namedOf(params: {
	candidates: Candidate[]
	query: MisplacedHelperQuery
}): Map<string, string> {
	const { candidates, query } = params
	const named = new Map<string, string>()
	for (const candidate of candidates) {
		const seed = candidate.imports.find((found) => isSeed({ query, found }))
		if (seed) named.set(candidate.file, seed.specifier)
	}
	return spreadThrough({ candidates, named })
}

function spreadThrough(params: {
	candidates: Candidate[]
	named: Map<string, string>
}): Map<string, string> {
	const { candidates } = params
	const seeds = params.named
	const named = new Map(seeds)
	let grown = true
	while (grown) {
		grown = false
		for (const candidate of candidates) {
			if (named.has(candidate.file)) continue
			const reached = candidate.imports.find(
				(found) => found.target !== undefined && named.has(found.target),
			)
			if (!reached) continue
			named.set(candidate.file, reached.specifier)
			grown = true
		}
	}
	return firstImportThrough({ candidates, named, seeds })
}

/** A spread file goes through the first import, in file order, that targets a named file; seeds keep theirs. */
function firstImportThrough(params: {
	candidates: Candidate[]
	named: Map<string, string>
	seeds: Map<string, string>
}): Map<string, string> {
	const { candidates, named, seeds } = params
	const through = new Map(named)
	for (const candidate of candidates) {
		if (seeds.has(candidate.file)) continue
		const first = candidate.imports.find(
			(found) => found.target !== undefined && named.has(found.target),
		)
		if (first) through.set(candidate.file, first.specifier)
	}
	return through
}

function heldFilesOf(query: MisplacedHelperQuery): Set<string> {
	const held = new Set<string>()
	for (const states of Object.values(query.ledger.production ?? {}))
		for (const files of Object.values(states)) for (const file of Object.keys(files)) held.add(file)
	return held
}

/** The named files production's own code reaches: imported by a production file of the change, through named files too. */
function productionOwnOf(params: {
	query: MisplacedHelperQuery
	candidates: Candidate[]
	named: Map<string, string>
	held: Set<string>
}): Set<string> {
	const { query, candidates, named, held } = params
	const importsByFile = new Map(candidates.map((candidate) => [candidate.file, candidate.imports]))
	const own = new Set<string>()
	const pending: string[] = []
	function reach(imports: NamedImport[]): void {
		for (const { target } of imports)
			if (target !== undefined && named.has(target) && !own.has(target)) {
				own.add(target)
				pending.push(target)
			}
	}
	for (const file of productionImportersOf({ query, named, held }))
		reach(importsByFile.get(file) ?? importsOf({ query, file }))
	for (let file = pending.pop(); file !== undefined; file = pending.pop())
		reach(importsByFile.get(file) ?? [])
	return own
}

function productionImportersOf(params: {
	query: MisplacedHelperQuery
	named: Map<string, string>
	held: Set<string>
}): string[] {
	const { query, named, held } = params
	return [...query.presence.paths]
		.filter(([file, path]) => path.state !== 'deleted' && SOURCE_FILE_PATTERN.test(file))
		.map(([file]) => file)
		.filter((file) => !named.has(file) || held.has(file))
		.filter((file) => isProductionPath({ ...query, file }))
}
