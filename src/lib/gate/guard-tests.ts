/**
 * The guard tests of this package (test files whose head comments hold a `@guard` line of their own): found under
 * `src/` and `test/`, run with `vitest run`, each failed file named on a `guard red:` line at the end of the output.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

import { makeScratchFolder } from '../scratch/make-scratch-folder.ts'
import { resolvePackageVitest } from '../tdd/package-vitest.ts'
import {
	GUARD_FAILED_STATUS,
	GUARD_OUTPUT_MAX_BYTES,
	GUARD_RED_LINE,
	GUARD_REPORT_FILE_NAME,
	GUARD_REPORT_FOLDER_PREFIX,
	GUARD_REPORTER_ARGUMENTS,
	GUARD_SKIPPED_FOLDER,
	GUARD_TAG_PATTERN,
	GUARD_TEST_FILE_PATTERN,
	GUARD_TEST_FOLDERS,
	HEAD_COMMENTS_PATTERN,
	NO_FAILED_FILE_LINE,
	NO_GUARD_FILE_LINE,
} from './guard-tests.constants.ts'
import { VITEST_JSON_OUTPUT_OPTION } from './scoped-tests.constants.ts'

import type {
	GuardTestsRun,
	GuardVitest,
	GuardVitestParams,
	GuardVitestRun,
} from './guard-tests.types.ts'

/** The guard files of the package at `root`: paths from the root with `/`, sorted. */
export function findGuardFiles(params: { root: string }): string[] {
	const { root } = params
	return GUARD_TEST_FOLDERS.flatMap((folder) => testFilesUnder({ root, folder }))
		.filter((file) => holdsGuardTag({ content: readFileSync(join(root, file), 'utf8') }))
		.sort()
}

/** The words vitest gets after `run`: the reporters, the JSON report's file, then the guard files. */
export function guardVitestWords(params: GuardVitestParams): string[] {
	const root = realpathSync(params.root)
	return [
		...GUARD_REPORTER_ARGUMENTS,
		VITEST_JSON_OUTPUT_OPTION.replace('{file}', () => params.report),
		// absolute under the root's real path (vitest's own root): a relative filter matches as a substring
		...params.files.map((file) => resolve(root, file)),
	]
}

/** Finds the guard files and runs them; `runVitest` stands for the package's own vitest. */
export function runGuardTests(params: { root: string; runVitest?: GuardVitest }): GuardTestsRun {
	const { root } = params
	const runVitest = params.runVitest ?? spawnGuardVitest
	const files = findGuardFiles({ root })
	if (files.length === 0) return { exitCode: 1, output: `${NO_GUARD_FILE_LINE}\n` }

	const folder = makeScratchFolder({ purpose: GUARD_REPORT_FOLDER_PREFIX, cwd: root })
	try {
		const report = join(folder, GUARD_REPORT_FILE_NAME)
		const run = runVitest({ root, files, report })
		const exitCode = run.status ?? 1
		if (exitCode === 0) return { exitCode, output: run.output }
		return { exitCode, output: withRedLines({ root, report, output: run.output }) }
	} finally {
		rmSync(folder, { recursive: true, force: true })
	}
}

/** The test files under `folder` of the package, from the root with `/`; none without the folder. */
function testFilesUnder(params: { root: string; folder: string }): string[] {
	const { root, folder } = params
	if (!existsSync(join(root, folder))) return []
	return readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
		const path = `${folder}/${entry.name}`
		if (entry.isDirectory())
			return entry.name === GUARD_SKIPPED_FOLDER ? [] : testFilesUnder({ root, folder: path })
		return entry.isFile() && GUARD_TEST_FILE_PATTERN.test(entry.name) ? [path] : []
	})
}

/** Whether the comments the file starts with hold the tag on a line of its own. */
function holdsGuardTag(params: { content: string }): boolean {
	const head = HEAD_COMMENTS_PATTERN.exec(params.content)
	return head !== null && GUARD_TAG_PATTERN.test(head[0])
}

/** The package's own `vitest run` over the guard files, its stdout and stderr as the output. */
function spawnGuardVitest(params: GuardVitestParams): GuardVitestRun {
	const vitest = resolvePackageVitest({ root: params.root })
	const run = spawnSync(vitest.command, [...vitest.arguments, ...guardVitestWords(params)], {
		cwd: params.root,
		encoding: 'utf8',
		maxBuffer: GUARD_OUTPUT_MAX_BYTES,
	})
	const failure = run.error ? `${run.error.message}\n` : ''
	return { status: run.status, output: `${run.stdout ?? ''}${run.stderr ?? ''}${failure}` }
}

/** `output`, then one `guard red:` line for each failed file of the report, or the line saying none is named. */
function withRedLines(params: { root: string; report: string; output: string }): string {
	const { output } = params
	const failed = failedFilesOf({ root: params.root, report: params.report })
	const lines = failed.length
		? failed.map((file) => GUARD_RED_LINE.replace('{file}', () => file))
		: [NO_FAILED_FILE_LINE]
	const separator = output === '' || output.endsWith('\n') ? '' : '\n'
	return `${output}${separator}${lines.join('\n')}\n`
}

/** The failed files vitest's JSON report names, from the package root with `/`, sorted; none without a report. */
function failedFilesOf(params: { root: string; report: string }): string[] {
	const root = realpathSync(params.root)
	return reportResultsOf({ report: params.report })
		.flatMap((result) =>
			typeof result === 'object' &&
			result !== null &&
			'status' in result &&
			result.status === GUARD_FAILED_STATUS &&
			'name' in result &&
			typeof result.name === 'string'
				? [relative(root, result.name).replaceAll('\\', '/')]
				: [],
		)
		.sort()
}

/** The report's test results; none when it is missing or cut short (a killed vitest). */
function reportResultsOf(params: { report: string }): unknown[] {
	if (!existsSync(params.report)) return []
	let parsed: unknown
	try {
		parsed = JSON.parse(readFileSync(params.report, 'utf8'))
	} catch {
		return []
	}
	if (typeof parsed !== 'object' || parsed === null || !('testResults' in parsed)) return []
	return Array.isArray(parsed.testResults) ? parsed.testResults : []
}
