/**
 * From a vitest run of test files to the cases `tdd` reasons about: each case (per project) with its own
 * hash (its name and its test call), whether it is new or changed since the base, and how it ended; a file
 * that fails while loading is answered with its failure.
 */
import { realpathSync } from 'node:fs'
import { relative } from 'node:path'

import { realPathOf } from '../file-system.ts'
import { readWrittenCase, readWrittenPath } from '../package-path.ts'
import { isCaseOfBase, isCaseOfChange } from './case-of-change.ts'
import { classifyFailure } from './classify-failure.ts'
import { isPythonCaseOfBase, isPythonCaseOfChange, pythonCaseBody } from './python-case.ts'
import { hashText, isProductionPath } from './tdd-files.ts'
import { CASE_ARGUMENT_SEPARATOR } from './tdd.constants.ts'
import { testCodeTokens } from './test-code-tokens.ts'
import { testCallTextAt } from './test-source.ts'

import type { PackageJson } from '../package-json.types.ts'
import type {
	CaseFailure,
	ChangedTestFile,
	SourceLocation,
	ReportedCase,
	ReportedModule,
	RunCase,
	NamedPath,
	ParsedTargets,
	SyncOutputs,
	TargetedFiles,
	TddTargets,
	TestCaseId,
	UnlistedFile,
} from './tdd.types.ts'

/**
 * `src/add.test.ts::add > one` → a named case; `src/add.test.ts` → a file: each file part read as a package path
 * (`readWrittenPath`, `readWrittenCase`), or the refusal of the first word that names none.
 */
export function parseTargets(params: {
	words: readonly string[]
	root: string
	prefix: string
}): ParsedTargets {
	const { root, prefix } = params
	const cases: TddTargets['cases'] = []
	const files: string[] = []
	const named: NamedPath[] = []
	for (const written of params.words) {
		const isCase = written.includes(CASE_ARGUMENT_SEPARATOR)
		const answer = isCase
			? readWrittenCase({ root, prefix, written })
			: readWrittenPath({ root, prefix, written })
		if ('refusal' in answer) return answer
		if (!isCase) {
			files.push(answer.path)
			named.push({ written, path: answer.path })
			continue
		}
		const separator = answer.path.indexOf(CASE_ARGUMENT_SEPARATOR)
		const file = answer.path.slice(0, separator)
		cases.push({ file, name: answer.path.slice(separator + CASE_ARGUMENT_SEPARATOR.length) })
		named.push({ written, path: file })
	}
	return { cases, files, named }
}

/**
 * The changed test files the command line points at (every changed one when it names none), and the named files
 * matching none of them, in the order named, each once.
 */
export function targetFiles(params: {
	changed: readonly ChangedTestFile[]
	targets: TddTargets
}): TargetedFiles {
	const { targets } = params
	const named = new Set([...targets.files, ...targets.cases.map((testCase) => testCase.file)])
	const present = new Set(params.changed.map((file) => file.file))
	const seen = new Set<string>()
	return {
		files: named.size ? params.changed.filter((file) => named.has(file.file)) : [...params.changed],
		unmatched: targets.named.filter(({ path }) => {
			if (present.has(path) || seen.has(path)) return false
			seen.add(path)
			return true
		}),
	}
}

/** Each case of the run, per project, in the order of the files then of the run. */
export function readRunCases(params: {
	root: string
	packageJson: PackageJson
	modules: readonly ReportedModule[]
	files: readonly ChangedTestFile[]
	/** The run's sync outputs (`readSyncOutputs`, read once by the caller): never production for the judge of a failure. */
	syncOutputs: SyncOutputs
}): { cases: RunCase[]; unlisted: UnlistedFile[] } {
	const { root } = params
	const cases: RunCase[] = []
	const unlisted: UnlistedFile[] = []
	for (const file of params.files) {
		const modules = modulesOf({ root, modules: params.modules, file: file.file })
		const testModule = mergeModules(modules)
		if (!testModule) continue
		const testFile = { path: testModule.file, text: file.text }
		const isProductionFile = productionFileJudge({
			root,
			packageJson: params.packageJson,
			syncOutputs: params.syncOutputs,
		})
		// a file that fails to load in any project lists no case: its loading projects never stand for it
		const unloaded = modules.find(
			(reported) => reported.errors.length && reported.cases.length === 0,
		)
		if (unloaded) {
			unlisted.push({
				file: file.file,
				failure: classifyFailure({
					error: unloaded.errors[0],
					testFile,
					atImport: true,
					isProductionFile,
				}),
			})
			continue
		}
		for (const reported of inStableOrder(testModule.cases)) {
			const error = reported.errors[0]
			const failure: CaseFailure | undefined =
				reported.state === 'failed' && error
					? classifyFailure({ error, testFile, atImport: false, isProductionFile })
					: undefined
			cases.push({
				file: file.file,
				name: reported.name,
				project: reported.project,
				state: reported.state,
				...(failure && { failure }),
				...(testModule.runner === 'pytest'
					? pythonIdentityOf({ file, reported })
					: {
							...caseIdentityOf({
								name: reported.name,
								file: file.file,
								text: file.text,
								location: reported.location,
							}),
							ofChange: isCaseOfChange({ file, name: reported.name, location: reported.location }),
							ofBase: isCaseOfBase({ file, name: reported.name }),
						}),
				...(reported.location && { location: reported.location }),
			})
		}
	}
	return { cases, unlisted }
}

/**
 * A pytest case's hash, change and base, read from the source the plugin reported (the TypeScript readers never
 * parse Python); a case it reported no source of is judged by its whole file: changed when the file changed, never
 * provably of the base.
 */
function pythonIdentityOf(params: {
	file: ChangedTestFile
	reported: ReportedCase
}): Pick<RunCase, 'caseHash' | 'body' | 'ofChange' | 'ofBase'> {
	const { file, reported } = params
	const { source } = reported
	if (!source)
		return {
			caseHash: caseHashOfBody({ name: reported.name, body: file.text }),
			body: file.text,
			ofChange: file.baseText === undefined || file.baseText !== file.text,
			ofBase: false,
		}
	const body = pythonCaseBody(source)
	return {
		caseHash: caseHashOfBody({ name: reported.name, body }),
		body,
		ofChange: isPythonCaseOfChange({ source, baseText: file.baseText }),
		ofBase: isPythonCaseOfBase({
			name: reported.name,
			source,
			text: file.text,
			baseText: file.baseText,
		}),
	}
}

/**
 * A case's hash and body: the tokens of its test call (a formatter pass keeps them, an edit does not), hashed with its
 * name.
 */
function caseIdentityOf(params: {
	name: string
	/** The test file, relative: its extension says how to parse the call. */
	file: string
	text: string
	location: SourceLocation | undefined
}): Pick<RunCase, 'caseHash' | 'body'> {
	const call = params.location
		? (testCallTextAt({ text: params.text, file: params.file, location: params.location }) ?? '')
		: ''
	const body = testCodeTokens({ text: call, file: params.file })
	return { caseHash: caseHashOfBody({ name: params.name, body }), body }
}

/**
 * sha256 of a case's name and body (`RunCase.body`): the case hash a receipt records. Under an earlier name, the hash
 * that case's receipts hold when its test call did not change (a moved case).
 */
export function caseHashOfBody(params: { name: string; body: string }): string {
	return hashText(`${params.name}\0${params.body}`)
}

/** The case is one the command line names (every case when it names none). */
export function isTargeted(params: { testCase: TestCaseId; targets: TddTargets }): boolean {
	const { targets, testCase } = params
	if (targets.cases.length === 0) return true
	return (
		targets.files.includes(testCase.file) ||
		targets.cases.some((named) => named.file === testCase.file && named.name === testCase.name)
	)
}

/** `file::name`, and ` [project]` when a project runs it. */
export function caseLabel(testCase: TestCaseId): string {
	return `${testCase.file}::${testCase.name}${testCase.project ? ` [${testCase.project}]` : ''}`
}

/**
 * The modules the run reported for a file relative to the root: one per project that runs it (vitest
 * answers real, absolute paths).
 */
export function modulesOf(params: {
	root: string
	modules: readonly ReportedModule[]
	file: string
}): ReportedModule[] {
	// spelled as on disk, as `realPathOf` spells the files: a root typed in another case still matches
	const realRoot = realpathSync.native(params.root)
	return params.modules.filter(
		(testModule) => relative(realRoot, realPathOf(testModule.file)) === params.file,
	)
}

/**
 * The cases of a file in the order of the file, and per project by its name: vitest reports the projects
 * of a run in the order they finish.
 */
function inStableOrder(cases: readonly ReportedCase[]): ReportedCase[] {
	const nameOrder = new Map<string, number>()
	for (const reported of cases)
		if (!nameOrder.has(reported.name)) nameOrder.set(reported.name, nameOrder.size)
	return [...cases].sort(
		(left, right) =>
			(nameOrder.get(left.name) ?? 0) - (nameOrder.get(right.name) ?? 0) ||
			left.project.localeCompare(right.project),
	)
}

/** One file's modules as one: the errors and the cases of every project. */
function mergeModules(modules: readonly ReportedModule[]): ReportedModule | undefined {
	if (modules.length === 0) return undefined
	return {
		file: modules[0].file,
		runner: modules[0].runner,
		errors: modules.flatMap((testModule) => testModule.errors),
		cases: modules.flatMap((testModule) => testModule.cases),
	}
}

/** An absolute path of the package's production code (not test code, not a dependency, not outside it). */
function productionFileJudge(params: {
	root: string
	packageJson: PackageJson
	syncOutputs: SyncOutputs
}): (path: string) => boolean {
	const realRoot = realpathSync.native(params.root)
	return function isProductionFile(path) {
		const file = relative(realRoot, realPathOf(path))
		return (
			!file.startsWith('..') &&
			!file.startsWith('/') &&
			isProductionPath({
				root: params.root,
				file,
				packageJson: params.packageJson,
				syncOutputs: params.syncOutputs,
			})
		)
	}
}
