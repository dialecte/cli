import type { LotCaseEntry, TddLedger, TestCaseId } from './tdd.types.ts'

/** What the lot base answered for a case recorded `revised`, as its receipt holds it. */
export type RevisedOnBase = {
	answer: 'passes' | 'red' | 'none'
	/** With `none`: why the base gave no answer. */
	why?: string
	/** With `none`: the production files the lot adds that the test loads. */
	lacks?: string[]
	/** The commit asked. */
	base: string
	/** The time of the red run that asked. */
	at: string
}

/** What a `revised` entry made of a case, as the gate record and `tdd status --json` hold it. */
export type RevisionLine = {
	/** The entry's case, file or glob; absent with `reason` when no entry of the lot file names the case. */
	entry?: string
	reason?: string
	/** The words of the lot base's answer; absent for a receipt of an older cli. */
	words?: string
}

/** What the reader of a case's answer compares it with. */
export type AskedRevision = {
	/** The package root. */
	root: string
	ledger: TddLedger
	testCase: TestCaseId
	/** The test code the case's file depends on. */
	dependencies: readonly string[]
	/** The lot base now, never the base a run was given; undefined when there is none to compare with. */
	lotBase: string | undefined
}

/** A case's answer, with why it no longer stands when it does not. */
export type LastAnswer = { answered: RevisedOnBase; outOfDate?: 'testCode' | 'lotBase' }

/** A case the hand-over card lists with the reason of its `revised` entry. */
export type ListedRevision = { receipt: TestCaseId; entry: Pick<LotCaseEntry, 'reason'> }
