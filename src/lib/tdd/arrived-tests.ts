/**
 * The test files the lot base brought in since the lot's cut, and what `tdd green` says of them. No runner is read
 * here: `judgeArrived` is given its runs.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { stripVTControlCharacters } from 'node:util'

import { SHORT_SHA_LENGTH } from '../gate-records/gate-records.constants.ts'
import { readGit, tryReadGit } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { caseLabel } from './case-id.ts'
import { firstLine } from './classify-failure.ts'
import { lotCutOf } from './lot-cut.ts'
import { ARRIVED_RUN_ID, MOVED_BASE_LINES } from './moved-base.constants.ts'
import { isTestFile } from './tdd-files.ts'
import {
	LISTED_ZERO_CASE_REASONS,
	NOT_A_VITEST_FILE_LINE,
	PYTEST_IGNORED_FILE_LINE,
} from './tdd.constants.ts'

import type {
	ArrivedReport,
	ArrivedRunners,
	ArrivedStatus,
	ArrivedTestFiles,
} from './arrived-tests.types.ts'
import type { BaseRedVerdict } from './base-red.types.ts'
import type { CaseFailure, RunCase, TddTargets, UnlistedFile, ZeroCaseFiles } from './tdd.types.ts'
import type { TestCodePresence } from './test-code-presence.types.ts'

/**
 * The test files the lot base brought in since the lot's cut (changed or added between the cut's merge-base with the
 * base and the base, present now, not changed by the lot since the base); `skip` when there is nothing to run; a
 * `refusal` when a store lot's cut cannot be read against the base.
 */
export function arrivedTestFilesOf(params: {
	root: string
	base: string
	atLotBase: boolean
	targets: TddTargets
	presence: TestCodePresence
	lotFolder: string | undefined
}): ArrivedTestFiles | { skip: true } | { refusal: string } {
	const { root, base, targets, presence, lotFolder } = params
	// a `--base` or HEAD base and a named target judge what was named
	if (!params.atLotBase || targets.files.length > 0 || targets.cases.length > 0)
		return { skip: true }
	const cut = lotCutOf({ root, lotFolder })
	if (cut.kind === 'unrecorded') return { refusal: MOVED_BASE_LINES.arrivedNoCut }
	if (cut.kind !== 'commit') return { skip: true }
	const from = tryReadGit({ root, args: ['merge-base', cut.commit, base] })?.trim()
	if (!from) return { refusal: noFromOf({ cut: cut.commit, base }) }
	if (from === base) return { skip: true }
	const files = changedBetween({ root, from, base }).filter(
		(file) =>
			isTestFile({ root, file }) && existsSync(join(root, file)) && !presence.paths.has(file),
	)
	return files.length > 0 ? { from, files: files.sort() } : { skip: true }
}

/** The refusal of a cut that shares no history with the base. */
function noFromOf(params: { cut: string; base: string }): string {
	const values = { cut: shortOf(params.cut), base: shortOf(params.base) }
	return fillMessage({ template: MOVED_BASE_LINES.arrivedNoFrom, values })
}

function shortOf(commit: string): string {
	return commit.slice(0, SHORT_SHA_LENGTH)
}

/**
 * The files added, modified or changed in type between two commits, relative to `root`; a rename or a copy is read as
 * the file it adds, whatever git is set to report.
 */
function changedBetween(params: { root: string; from: string; base: string }): string[] {
	const { root, from, base } = params
	const options = ['--name-only', '--no-renames', '--diff-filter=AMT', '--relative', '-z']
	const args = ['diff', ...options, from, base]
	return readGit({ root, args }).split('\0').filter(Boolean)
}

/**
 * Runs the arrived files, then their failing cases on the plain base: a case that passes there is refused, one that
 * fails there too is named and not counted, one the base cannot judge is refused. No receipt: an arrived case is the
 * base's and owes no proof.
 */
export async function judgeArrived(
	params: ArrivedRunners & { arrived: ArrivedTestFiles | { refusal: string } },
): Promise<ArrivedReport> {
	const { arrived } = params
	if ('refusal' in arrived)
		return reportOf({ statuses: [unjudgedOf({ id: '', detail: arrived.refusal })], suffix: '' })
	const run = await params.runFiles()
	if ('failure' in run) {
		const detail = withReason({ text: MOVED_BASE_LINES.arrivedRunFailed, reason: causeOf(run) })
		const statuses = [unjudgedOf({ id: ARRIVED_RUN_ID, detail })]
		return reportOf({ statuses, suffix: suffixOf({ arrived, passed: 0, statuses }) })
	}
	const failed = run.cases.filter((testCase) => testCase.state === 'failed')
	const onBase = failed.length > 0 ? await params.runOnBase(failed) : new Map()
	const statuses = [
		...run.unlisted.map(unlistedStatusOf),
		...outsideStatusesOf(run.zeroCases),
		...failed.map((testCase) =>
			failedStatusOf({ testCase, verdict: onBase.get(caseLabel(testCase)) }),
		),
	]
	const passed = run.cases.filter((testCase) => testCase.state === 'passed').length
	return reportOf({ statuses, suffix: suffixOf({ arrived, passed, statuses }) })
}

/** A refusal the lot cannot answer by editing a test: its route says to run again or report. */
function unjudgedOf(params: { id: string; detail: string }): ArrivedStatus {
	return { label: 'refused', ...params, route: 'arrivedUnjudgedRoute' }
}

/** `text`, then `: <reason>` when there is one. */
function withReason(params: { text: string; reason: string | undefined }): string {
	return params.reason ? `${params.text}: ${params.reason}` : params.text
}

/** A failed run's reason and the last lines its runner printed, on one line without colours. */
function causeOf(run: { failure: string; tail?: readonly string[] }): string {
	const lines = [run.failure, ...(run.tail ?? [])]
	return lines
		.map((line) => stripVTControlCharacters(line).trim())
		.filter(Boolean)
		.join(' ')
}

/** A file whose cases cannot be listed: it fails to load against the lot's change. */
function unlistedStatusOf(file: UnlistedFile): ArrivedStatus {
	const reason = firstLine(file.failure.message)
	return {
		label: 'refused',
		id: file.file,
		detail: withReason({ text: MOVED_BASE_LINES.arrivedUnlisted, reason }),
		route: 'arrivedRoute',
	}
}

/**
 * The files that ran no case, each named and not counted; a file whose cases are all skipped gets no line, as a
 * skipped case is counted nowhere.
 */
function outsideStatusesOf(zeroCases: ZeroCaseFiles): ArrivedStatus[] {
	function statusOf(id: string, detail: string): ArrivedStatus {
		return { label: 'outside', id, detail: `${detail}${MOVED_BASE_LINES.arrivedOutsideEnd}` }
	}
	return [
		...zeroCases.refused
			.filter(({ reason }) => !LISTED_ZERO_CASE_REASONS.includes(reason))
			.map(({ file, reason }) => statusOf(file, reason)),
		...zeroCases.notVitest.map((file) => statusOf(file, NOT_A_VITEST_FILE_LINE)),
		...zeroCases.pytestIgnored.map((file) => statusOf(file, PYTEST_IGNORED_FILE_LINE)),
	]
}

/** What a case failing here is, by what it did on the plain base. */
function failedStatusOf(params: {
	testCase: RunCase
	verdict: BaseRedVerdict | undefined
}): ArrivedStatus {
	const { testCase, verdict } = params
	const id = caseLabel(testCase)
	if (verdict?.kind === 'passes') {
		const reason = failureTextOf(testCase.failure)
		const detail = withReason({ text: MOVED_BASE_LINES.arrivedBreaks, reason })
		return { label: 'refused', id, detail, route: 'arrivedRoute' }
	}
	if (verdict?.kind === 'red' || verdict?.failedOnBase)
		return { label: 'arrived', id, detail: MOVED_BASE_LINES.arrivedBaseFails }
	const detail = withReason({ text: MOVED_BASE_LINES.arrivedUnjudged, reason: verdict?.reason })
	return unjudgedOf({ id, detail })
}

function failureTextOf(failure: CaseFailure | undefined): string | undefined {
	return failure && `${failure.kind}: ${firstLine(failure.message)}`
}

/** The statuses with each route they call for, once. */
function reportOf(params: { statuses: ArrivedStatus[]; suffix: string }): ArrivedReport {
	const { statuses, suffix } = params
	const routes = (['arrivedRoute', 'arrivedUnjudgedRoute'] as const)
		.filter((route) => statuses.some((status) => status.route === route))
		.map((route) => MOVED_BASE_LINES[route])
	return { statuses, routes, suffix }
}

/** The summary's counts of the arrived files. */
function suffixOf(params: {
	arrived: ArrivedTestFiles
	passed: number
	statuses: readonly ArrivedStatus[]
}): string {
	const { arrived, passed, statuses } = params
	function countOf(label: ArrivedStatus['label']): string {
		return String(statuses.filter((status) => status.label === label).length)
	}
	return fillMessage({
		template: MOVED_BASE_LINES.arrivedSummary,
		values: {
			from: shortOf(arrived.from),
			files: String(arrived.files.length),
			passed: String(passed),
			refused: countOf('refused'),
			baseFails: countOf('arrived'),
		},
	})
}
