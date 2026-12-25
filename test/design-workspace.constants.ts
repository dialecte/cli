/** The texts and paths of the `lot design` cases. */
import { PLAN_WIRING_TABLE_TEXT } from './brief-workspace.constants.ts'

/** Where a case writes the lot's design: a file of the lot's repository, so inside a git work tree. */
export const DESIGN_PATH = 'plans/DESIGN.md'

/** The design's first content. */
export const DESIGN_TEXT = `# Design\n\nThe records move into one reader.\n${PLAN_WIRING_TABLE_TEXT}`

/** The design's content after an edit. */
export const EDITED_DESIGN_TEXT = `# Design\n\nThe records move into two readers.\n${PLAN_WIRING_TABLE_TEXT}`

/** The shared area the cases' repository declares (`dialecte.risk.high`): the lot's `src/` scope is broader than it. */
export const DECLARED_GLOB = 'src/lib/store/**'

/** The time every `lot design` case records at. */
export const DESIGN_TIME = new Date('2026-11-17T12:00:00.000Z')

/** A person approving or waiving a design. */
export const APPROVER = 'person-a'

/** The waiver's reason. */
export const WAIVER_REASON = 'started before the design gate'

/** The shared area of the gate's cases: the lot's `src/` scope is broader than it. */
export const STORE_GLOB = 'src/lib/store/**'

/** A shared area outside the lot's `src/` scope: only an edit there reaches it. */
export const OUTSIDE_GLOB = 'lib/core/**'

/** The need a design is approved for when the lot reaches `STORE_GLOB` through its scope. */
export const STORE_NEED = [{ kind: 'shared' as const, glob: STORE_GLOB, path: 'src' }]

/** A production file of the gate's packages. */
export const PRODUCTION_FILE = 'src/add.ts'

/** A test file of the gate's packages. */
export const TEST_FILE = 'src/add.test.ts'

/** The store lot of a landing repository. */
export const LANDING_LOT = '0001-repo-x'

/** The review file a case saves beside the design. */
export const REVIEW_NAME = 'critic-1.md'

/** The verdict line of a review that passes the design. */
export const READY_VERDICT_LINE = 'Verdict: READY'

/** The verdict line of a review that does not. */
export const NOT_READY_VERDICT_LINE = 'Verdict: NOT READY'

/** What the `lot design` standing prints before the short base commit, when the lot's worktree is gone. */
export const RECORDED_BASE_NOTE =
	'! the worktree is gone: the shared areas are read at the base recorded at the start, '
