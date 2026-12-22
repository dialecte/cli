/** The texts of the gate part's refusals on `lot approve`; `{…}` placeholders filled. */
export const GATE_EVIDENCE_TEXTS = {
	gateStale: 'the gate on record ran on another tree ({mode}, {at})',
	gateEmpty: 'the gate on record ({mode}) judged no test file; the change holds {count}',
	gateMissing: 'no gate on record; the change holds {count} test file(s)',
	route: ': dialecte gate --{route} in {worktree}, then dialecte lot approve {lot}',
	configInvalid: 'the gate config of {worktree} does not validate: {finding}',
	noFold: "no gate list of {worktree} holds a test step that can record the change's tests",
	readFailed: 'the gate evidence cannot be read: {read} ({code})',
	configRoute: ': fix {file}, then dialecte lot approve {lot}',
	noFoldRoute:
		': add a step with counts: tests the package can run to {file}, then dialecte lot approve {lot}',
	testsRoute:
		': in {worktree} run dialecte gate --release and dialecte tdd green, then dialecte lot approve {lot}',
	headTreeRoute:
		': git -C {worktree} rev-parse HEAD^{tree} shows why; fix it, then dialecte lot approve {lot}',
	testFilesRoute:
		': dialecte tdd status in {worktree} shows why; fix it, then dialecte lot approve {lot}',
	stepSourceRoute:
		': fix package.json or dialecte.json so it reads, then dialecte lot approve {lot}',
} as const

/** What `{read}` names in `readFailed`: the read of the gate evidence that failed. */
export const GATE_EVIDENCE_READS = {
	testsRecord: 'tests.json',
	stepSource: 'the gate step source',
	gateConfig: 'the gate config',
	headTree: 'the committed HEAD tree',
	testFiles: "the change's test files",
} as const

/** The `{code}` of a failed read that has no error code: `unreadable` for a tests record that does not read, `unknown` for a throw that is no error. */
export const GATE_EVIDENCE_CODES = {
	unreadable: 'unreadable',
	unknown: 'unknown',
} as const

/** What `{file}` names in the config and no-fold routes, by the origin of the gate's step source. */
export const CONFIG_FILES = {
	'package.json': 'dialecte.gate in package.json',
	'dialecte.json': 'the gate of dialecte.json',
	inferred: 'a dialecte.json',
} as const

/** The commit a probe of a rebased run names: any, only whether the step rewrites matters. */
export const PROBE_COMMIT = 'HEAD'
