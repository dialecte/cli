import type { TransitionDraft } from './store.types.ts'

/** The answer of `reopenOf`: nothing to do, a refusal (exit 2), a start of a lot reopened already, or the reopen to write. */
export type ReopenDecision =
	| { kind: 'none' }
	| { kind: 'refused'; lines: string[] }
	| { kind: 'already' }
	| { kind: 'reopen'; draft: TransitionDraft; approvedHead: boolean }
