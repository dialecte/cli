import type { BaseRedVerdict } from './base-red.types.ts'
import type { MOVED_BASE_LINES } from './moved-base.constants.ts'
import type { RunCase, TestCaseId, UnlistedFile, ZeroCaseFiles } from './tdd.types.ts'

/** The test files the lot base brought in since the lot's cut, and the commit they are read from. */
export type ArrivedTestFiles = { from: string; files: string[] }

/** What the run of the arrived files listed, or why it failed as a whole. */
export type ArrivedRun =
	| { cases: RunCase[]; unlisted: UnlistedFile[]; zeroCases: ZeroCaseFiles }
	/** `tail`: the last lines the runner printed, the cause of its failure. */
	| { failure: string; tail?: readonly string[] }

/** The runners `judgeArrived` is given: the arrived files here, then cases of them on the plain base. */
export type ArrivedRunners = {
	runFiles: () => Promise<ArrivedRun>
	runOnBase: (testCases: TestCaseId[]) => Promise<Map<string, BaseRedVerdict>>
}

/** One status line about the arrived files, with the route it calls for. */
export type ArrivedStatus = {
	label: 'refused' | 'arrived' | 'outside'
	id: string
	detail: string
	route?: Extract<keyof typeof MOVED_BASE_LINES, 'arrivedRoute' | 'arrivedUnjudgedRoute'>
}

/** What `tdd green` adds for the arrived files: its status lines, each route once, and the summary's suffix. */
export type ArrivedReport = { statuses: ArrivedStatus[]; routes: string[]; suffix: string }
