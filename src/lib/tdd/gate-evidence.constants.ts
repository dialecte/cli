/** The texts of the gate part's refusals on `lot approve`; `{…}` placeholders filled. */
export const GATE_EVIDENCE_TEXTS = {
	gateStale: 'the gate on record ran on another tree ({mode}, {at})',
	gateEmpty: 'the gate on record ({mode}) judged no test file; the change holds {count}',
	gateMissing: 'no gate on record; the change holds {count} test file(s)',
	route: ': dialecte gate --{route} in {worktree}, then dialecte lot approve {lot}',
} as const

/** The commit a probe of a rebased run names: any, only whether the step rewrites matters. */
export const PROBE_COMMIT = 'HEAD'
