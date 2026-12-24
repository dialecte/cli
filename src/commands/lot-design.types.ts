import type { LotStatusDesign } from '../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type {
	DesignApprovedLine,
	DesignRecordedLine,
	DesignReviews,
	VerdictStandingState,
} from '../lib/design/design.types.ts'
import type { LotStateName } from '../lib/store/store.types.ts'

/** What `lot design` was asked: record a file or the plan's spec, approve, waive, or print the standing. */
export type DesignRequest =
	| { kind: 'record'; file: string | undefined }
	| { kind: 'approve'; by: string; reason?: string; verdicts: string[] }
	| { kind: 'waive'; by: string; reason: string }
	| { kind: 'show' }

/** The lot `lot design` acts on: its full name, folder, state and repository. */
export type DesignLotPlace = {
	lot: string
	lotFolder: string
	state: LotStateName
	repository: string
}

/** The reviews of a design not approved as `lot design --json` gives them: their state and the files that decide it. */
export type DesignVerdictJson = { state: VerdictStandingState; files: string[] }

/** `lot design --json`: the standing, and the reviews while the design is not approved (null otherwise). */
export type DesignShowJson = LotStatusDesign & { verdict: DesignVerdictJson | null }

/** Where `lot design` reads files from: its folder, and the shared temporary folders a file is refused (or skipped) in. */
export type DesignFileRoots = { cwd: string; sharedTemporaryRoots: readonly string[] }

/** What `lot design --approve` writes once every check passed: the last recorded line, its reviews, the signer and the approved line. */
export type DesignApprovalReady = {
	last: DesignRecordedLine
	reviews: DesignReviews
	by: string
	line: DesignApprovedLine
}

/** Whether `lot design --approve` would approve: the refusal it returns, or what it writes. */
export type DesignApprovalReadiness = { refusal: CommandResult } | { ready: DesignApprovalReady }
