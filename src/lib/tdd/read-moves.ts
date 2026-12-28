/**
 * The moves of a change's cases, read from the run's cases: exactly by their test call (`findMovedCases`,
 * static), then by name for the cases a runner registers with no exact move (`findMovedByName`), whose base
 * names exist only at run time: one collect-only run over the base text of the candidate source files, paid
 * only when a split is detected statically (a source deleted, or one whose base ran a registering statement
 * it no longer runs) and such a case is new or changed. That run happens in a scratch copy of the base tree outside the
 * worktree (its `node_modules` linked), removed when it ends: nothing of it stays behind.
 */
import { rmSync } from 'node:fs'

import { makeScratchFolder } from '../scratch/make-scratch-folder.ts'
import { copyBaseTree } from './base-tree.ts'
import { caseLabel } from './case-id.ts'
import { findMovedByName, findMovedCases, movedCaseLabels } from './moved-cases.ts'
import { runTestCases } from './run-test-cases.ts'
import { readRunCases } from './select-cases.ts'
import { listDeletedTestFiles, readAtBase, readSyncOutputs } from './tdd-files.ts'
import {
	BASE_COLLECT_FOLDER_PREFIX,
	BASE_COLLECT_TIMEOUT_MS,
	PYTHON_FILE_PATTERN,
} from './tdd.constants.ts'
import { testCodeTokens } from './test-code-tokens.ts'
import { indexTestCalls, listSurroundings, testCallAt } from './test-source.ts'
import { baseLacksProjects } from './vitest-selection.ts'

import type { PackageDeclaration } from './package-declaration.types.ts'
import type {
	BaseCollect,
	ChangedTestFile,
	DeletedTestFile,
	NamedRegistration,
	RunCase,
	TddMoves,
	TestCallIndex,
	VitestSelectionReader,
} from './tdd.types.ts'
import type { TestCodePresence } from './test-code-presence.types.ts'

/**
 * The moves of the cases of `files` (the new and changed test files of the run) from the base. A pytest case never
 * moves across files (moved, it is a new case: a red or an accept): its files and cases are left out.
 */
export function readMoves(params: {
	root: string
	base: string
	/** The run's presence map of the change since the base. */
	presence: TestCodePresence
	declaration: PackageDeclaration
	files: readonly ChangedTestFile[]
	cases: readonly RunCase[]
	/** The command's selection of vitest projects: the base collect selects the same ones. Default: every project. */
	vitestSelection?: VitestSelectionReader
}): Promise<TddMoves> {
	return readScriptMoves({
		...params,
		files: params.files.filter((file) => !PYTHON_FILE_PATTERN.test(file.file)),
		cases: params.cases.filter((testCase) => !PYTHON_FILE_PATTERN.test(testCase.file)),
	})
}

/** The moves of the cases of JS/TS test files, from the JS/TS test files the change deletes too. */
async function readScriptMoves(params: {
	root: string
	base: string
	presence: TestCodePresence
	declaration: PackageDeclaration
	files: readonly ChangedTestFile[]
	cases: readonly RunCase[]
	vitestSelection?: VitestSelectionReader
}): Promise<TddMoves> {
	const { root, base } = params
	const deleted = listDeletedTestFiles(params)
		.filter((file) => !PYTHON_FILE_PATTERN.test(file))
		.flatMap((file): DeletedTestFile[] => {
			const baseText = readAtBase({ root, base, file })
			return baseText === undefined ? [] : [{ file, baseText }]
		})
	const exact = findMovedCases({
		files: params.files,
		deleted,
		cases: params.cases.map((testCase) => ({
			file: testCase.file,
			name: testCase.name,
			project: testCase.project,
			location: testCase.location,
		})),
	})
	const movedExactly = movedCaseLabels({ exact, byName: { groups: [], ambiguous: [] } })
	const registrations = runnerRegistrations({
		files: params.files,
		cases: params.cases.filter((testCase) => !movedExactly.has(caseLabel(testCase))),
	})
	const owing = registrations.some(({ testCase }) => testCase.ofChange)
	// a split is detected statically: a source deleted, or one whose base ran a registering statement it no
	// longer runs (a row added to a table keeps its loop: no split, no base collect)
	const sources = [
		...deleted,
		...params.files.flatMap((file): DeletedTestFile[] =>
			file.baseText !== undefined &&
			lostRegistering({ file: file.file, baseText: file.baseText, text: file.text })
				? [
						{
							file: file.file,
							baseText: file.baseText,
							...(file.baseFile !== undefined && { baseFile: file.baseFile }),
						},
					]
				: [],
		),
	]
	const none = { groups: [], ambiguous: [] }
	if (!owing || sources.length === 0) return { exact, byName: none }
	const collected = await collectAtBase({
		root,
		base,
		declaration: params.declaration,
		sources,
		vitestSelection: params.vitestSelection,
	})
	if ('failure' in collected.result)
		return {
			exact,
			byName: none,
			baseCollect: { ...collected.baseCollect, failure: collected.result.failure },
		}
	// a source counts when the change deletes it, or it registers fewer cases now than at the base
	const deletedFiles = new Set(deleted.map((file) => file.file))
	const countNow = countByFile(params.cases)
	const countAtBase = countByFile(collected.result)
	const baseCases = collected.result.filter(
		(registration) =>
			deletedFiles.has(registration.file) ||
			(countAtBase.get(registration.file) ?? 0) > (countNow.get(registration.file) ?? 0),
	)
	return {
		exact,
		byName: findMovedByName({
			cases: registrations.map(({ registration }) => registration),
			baseCases,
		}),
		baseCollect: collected.baseCollect,
	}
}

/** The cases with their moves applied: a moved case is a case of the base (not of the change). */
export function applyMoves(params: { cases: readonly RunCase[]; moves: TddMoves }): RunCase[] {
	const moved = movedCaseLabels(params.moves)
	return params.cases.map((testCase) =>
		moved.has(caseLabel(testCase)) ? { ...testCase, ofChange: false, ofBase: true } : testCase,
	)
}

/**
 * The cases a runner registers (the call at their location is no test call: a helper's), each with that
 * call's text; a case at a test call (or with no location) is none.
 */
function runnerRegistrations(params: {
	files: readonly ChangedTestFile[]
	cases: readonly RunCase[]
}): Array<{ testCase: RunCase; registration: NamedRegistration }> {
	const textByFile = new Map(params.files.map((file) => [file.file, file.text]))
	const indexes = new Map<string, TestCallIndex>()
	return params.cases.flatMap((testCase) => {
		const text = textByFile.get(testCase.file)
		if (text === undefined || !testCase.location) return []
		const runner = runnerAt({ file: testCase.file, text, location: testCase.location, indexes })
		if (runner === undefined) return []
		return [
			{
				testCase,
				registration: {
					file: testCase.file,
					name: testCase.name,
					project: testCase.project,
					runner,
				},
			},
		]
	})
}

/** The runner call at the location, or undefined when the location is a test call; each file parsed once. */
function runnerAt(params: {
	file: string
	text: string
	location: NonNullable<RunCase['location']>
	indexes: Map<string, TestCallIndex>
}): string | undefined {
	const index = params.indexes.get(params.file) ?? indexTestCalls(params)
	params.indexes.set(params.file, index)
	if (testCallAt({ index, location: params.location })) return undefined
	return index.callTextAt(params.location) ?? ''
}

/**
 * The changed file may have lost cases a runner registered: its base text runs a statement holding a call,
 * outside its test calls, that its text now no longer runs under the same describe path (by tokens).
 */
function lostRegistering(params: { file: string; baseText: string; text: string }): boolean {
	const { file } = params
	function keysOf(text: string): string[] {
		return listSurroundings({ text, file })
			.statements.filter((statement) => statement.calls)
			.map((statement) => `${statement.path}\0${testCodeTokens({ text: statement.text, file })}`)
	}
	const now = new Set(keysOf(params.text))
	return keysOf(params.baseText).some((key) => !now.has(key))
}

/**
 * The cases the base registered in the source files, each with its runner call (undefined for a direct test
 * call): one collect-only run, bounded, in a scratch copy of the base tree outside the worktree, removed after. A
 * renamed source is collected at its base path (`baseFile`), its cases reported at its path now.
 */
async function collectAtBase(params: {
	root: string
	base: string
	declaration: PackageDeclaration
	sources: readonly DeletedTestFile[]
	vitestSelection: VitestSelectionReader | undefined
}): Promise<{ result: NamedRegistration[] | { failure: string }; baseCollect: BaseCollect }> {
	const started = Date.now()
	const folder = makeScratchFolder({ purpose: BASE_COLLECT_FOLDER_PREFIX, cwd: params.root })
	function baseCollect(): BaseCollect {
		return { files: params.sources.length, milliseconds: Date.now() - started }
	}
	try {
		const copied = await copyBaseTree({ root: params.root, base: params.base, folder })
		if (copied) return { result: { failure: copied }, baseCollect: baseCollect() }
		// the base collects in the head's CI projects: a name its config lacks fails the collect, naming it
		const lacking = await baseLacksProjects({
			reader: params.vitestSelection,
			folder,
			base: params.base,
			files: params.sources.map((source) => source.baseFile ?? source.file),
		})
		if (lacking) return { result: lacking, baseCollect: baseCollect() }
		const modules = await runTestCases({
			root: folder,
			files: params.sources.map((source) => source.baseFile ?? source.file),
			filter: 'collect',
			timeoutMs: BASE_COLLECT_TIMEOUT_MS,
			...(params.vitestSelection && { vitestSelection: params.vitestSelection }),
		})
		if ('failure' in modules) return { result: modules, baseCollect: baseCollect() }
		const files = params.sources.map((source) => ({
			file: source.baseFile ?? source.file,
			text: source.baseText,
			baseText: source.baseText,
		}))
		// the path now of each source, by its path at the base
		const pathNow = new Map(
			params.sources.map((source) => [source.baseFile ?? source.file, source.file]),
		)
		const { cases } = readRunCases({
			root: folder,
			declaration: params.declaration,
			modules,
			files,
			syncOutputs: readSyncOutputs(folder),
		})
		const indexes = new Map<string, TestCallIndex>()
		const textByFile = new Map(files.map((file) => [file.file, file.text]))
		const result = cases.map((testCase): NamedRegistration => ({
			file: pathNow.get(testCase.file) ?? testCase.file,
			name: testCase.name,
			project: testCase.project,
			runner: testCase.location
				? runnerAt({
						file: testCase.file,
						text: textByFile.get(testCase.file) ?? '',
						location: testCase.location,
						indexes,
					})
				: undefined,
		}))
		return { result, baseCollect: baseCollect() }
	} finally {
		rmSync(folder, { recursive: true, force: true })
	}
}

/** How many cases each file holds, every project counted. */
function countByFile(cases: ReadonlyArray<{ file: string }>): Map<string, number> {
	const counts = new Map<string, number>()
	for (const { file } of cases) counts.set(file, (counts.get(file) ?? 0) + 1)
	return counts
}
