import type { RetiredRed } from './retired-reds.types.ts'
import type { TddLedger, TestCaseId } from './tdd.types.ts'

/**
 * The case as it is now: its `caseHash` when the caller reads its cases through the tdd case reader (`judgeRed`,
 * `tdd green`, `tdd status`, the gate's `tdd` step), else the sha256 of its test file's bytes now (the commit hook's
 * `tdd` step, the hand-over card).
 */
export type AcceptCurrent = { caseHash: string } | { fileHash: string }

/** What an accept rests on: a round red (`round-<k>`), a pass on the lot base, a person's signature. */
export type AcceptEvidenceKind = 'base' | `round-${number}` | 'person'

/**
 * One line of the lot store's `accepts.jsonl` (append-only): an accept written by `lot accept` with its evidence, a
 * `confirmed` line `tdd red` / `tdd green` append when the case's hash still matches but its test file's bytes changed,
 * a `removed` line `lot accept --remove` appends.
 */
export type AcceptStoreLine =
	| {
			kind: 'accept'
			/** The package root relative to the repository. */
			package: string
			/** `<file>::<name>`, ` [project]` when the case runs in a project. */
			case: string
			caseHash: string
			/** sha256 of the test file's bytes when the line was written. */
			fileHash: string
			evidence: AcceptEvidenceKind
			reason: string
			at: string
			/** A person accept: who signed. */
			by?: string
			/** A round red: when it was taken, the throwaway's production hash then and the base it was measured from. */
			red?: { at: string; productionHash: string; base: string }
	  }
	| {
			kind: 'confirmed'
			package: string
			case: string
			caseHash: string
			fileHash: string
			at: string
	  }
	| { kind: 'removed'; package: string; case: string; at: string }

/** What the evidence reader makes of a case: its evidence (`base`, `round-<k>`, `person <who>`), or the line why none. */
export type AcceptEvidence =
	| { evidence: 'base' | `round-${number}` | `person ${string}` }
	| { none: string }

export type AcceptEvidenceParams = {
	testCase: TestCaseId
	current: AcceptCurrent
	/** The worktree's tdd ledger. */
	ledger: TddLedger
	/** The lot store's `accepts.jsonl` lines of the case's package, oldest first. */
	storeLines: readonly AcceptStoreLine[]
	/** The lot's name, for the route a line names; `<lot>` when left out. */
	lot?: string
	/** The lot store's retirements of reds; none when left out. */
	retired?: readonly RetiredRed[]
}

/**
 * Each case a reader of the lot file checks its entries at, by its label (`caseLabel`, or an entry's case as written for
 * the readers that list no case): the case and what it is now.
 */
export type AcceptCurrents = ReadonlyMap<string, { testCase: TestCaseId; current: AcceptCurrent }>
