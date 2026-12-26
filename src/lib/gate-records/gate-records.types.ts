/**
 * What `dialecte gate` and `dialecte rules` record in the worktree's git folder (`git rev-parse --git-path
 * <file>`), and the gate lines the hand-over card prints from those records.
 */
import type { ReleaseChangelog } from '../changelog/changelog.types.ts'
import type { UsedGateBase } from '../gate/gate-base.types.ts'
import type {
	GateMode,
	StepCounts,
	StepSelection,
	StepStatus,
	TestSelects,
} from '../gate/gate.types.ts'
import type { Judge } from '../judge/judge.types.ts'
import type { AllowedCounts } from '../rules/allow-comments.types.ts'
import type { DuplicateCaseId, JudgedCase } from '../tdd/tdd.types.ts'
import type { ModeCommandHashes } from './mode-command-hashes.types.ts'

/**
 * The working state of a worktree: `tree` the git tree it would commit (HEAD's with the changed and untracked
 * unignored files on top), `nested` the untracked nested repositories below the package (listed as `dir/`),
 * relative to the package.
 */
export type WorkingState = { tree: string; nested: readonly string[] }

/** One step of a gate run as recorded: the hygiene is no step, never recorded. */
export type RecordedStep = {
	name: string
	status: StepStatus
	/** What the step's own summary lines said (`readStepCounts`); `{}` when it printed none. */
	counts: StepCounts
	/** Why a passed step ran no test, or what an exemption covers. */
	note?: string
	/** Why the step failed or was skipped. */
	reason?: string
	/** The step ran an npm script the package lacks (true only). */
	unwired?: true
	/** The step is a default step the package opted out of: the reason it gave. */
	optedOut?: string
	/** The tdd step: the cases of the change it judged, what the card counts (`TddCheck.cases`). */
	cases?: JudgedCase[]
	/** The tdd step: the grouped lines of the cases moved from the base, what the card shows. */
	moved?: string[]
	/** The tdd step: the case ids more than one case holds, what the card lists. */
	duplicates?: DuplicateCaseId[]
	/**
	 * A step a record of another run answered: the run that really ran it (its time, HEAD and, from `gate --hook`'s
	 * own records, its mode); a hand-over's hook record names the time and short HEAD its hook's line printed.
	 */
	reused?: StepOrigin
	/** A scoped step that wrote a valid selection: what it recorded. */
	selection?: StepSelection
	/** The configured step is heavy (true only, never false). */
	heavy?: true
	/** A failed or flaky step: every file it named as failing, sorted, unique. */
	failing?: string[]
	/** A failed or flaky step: the test keys it named as failing, sorted, unique. */
	failingKeys?: string[]
	/** A failed or flaky step: the cases it named as failing, each `<key> > <path>`. */
	failingCases?: string[]
	/** A step configured to count tests that ran (true only). */
	testStep?: true
	/** A test step that ran: how its configured step chose its tests. */
	selects?: TestSelects
	/** A vitest test step whose command skips files (true only): its record is never a whole-suite pass. */
	skipsFiles?: true
	/** A test step that ran: the test keys its runs name as run. */
	ranFiles?: string[]
	/** A passed test step that selects all: the project names its command selects, sorted, unique; absent when it makes no claim. */
	projects?: string[]
	/** What the step ran as (`hashGateStep`): another record's step of the same hash answers it; absent on a record of an older cli. */
	stepHash?: string
}

/**
 * The run a step names: when it ran (ISO 8601), its HEAD (full, or the short sha a hook's line printed) and the mode
 * of its record; no number (a hook's printed line carries none).
 */
export type StepOrigin = { at: string; head: string; mode?: GateRecordMode }

/**
 * The run a record answers for: its time and HEAD, its number in the store's gate sequence, and its judge, absent for a
 * run whose record names none.
 */
export type RecordOrigin = StepOrigin & { seq: number; judge?: Judge }

/** What wrote a gate record: `dialecte gate --fast` / `--full`, `dialecte contrib`, or a commit's hook during `handover run`. */
export type GateRecordMode = GateMode | 'hook' | 'hook-gate' | 'contrib'

/**
 * What a check ran on, as a record names it: the tree it ran on, what npm had installed, what ran, and the
 * folders of the `file:` dependencies as they were. Two records with the same key checked the same thing.
 */
export type CheckKey = {
	/** The git tree id of the state it ran on. */
	tree: string
	/** The lock key of the checked tree's `package-lock.json` (`computeLockKey`), `none` when it holds none. */
	lockHash: string
	/** sha256 (hex) of what ran: the gate's resolved steps and `--base`, or the commit hook's files. */
	commandHash: string
	/** sha256 (hex) over the folders of the `file:` dependencies (paths, sizes, mtimes). */
	linked: string
	/**
	 * A contrib run's changelog row: the base's and the merge-base's `CHANGELOG.md` it judged released sections
	 * against (folded in `commandHash`; kept here so a record that no longer answers can say why). Absent in records
	 * written before, and in every other mode.
	 */
	releaseChangelog?: ReleaseChangelog
}

/** What recording a run did: whether the record went to the store, and the state hash it holds (null: none written). */
export type RecordedRun = { stored: boolean; stateHash: string | null }

/**
 * `dialecte-gate-fast.json` / `dialecte-gate-full.json`: the last gate run of that mode that reached its
 * steps (a run refused at the hygiene leaves the file as it was).
 * `dialecte-gate-hook.json`: the last commit hook `handover run` saw end (a stalled one records nothing).
 */
export type GateRecord = {
	mode: GateRecordMode
	/** Its number in the store's gate sequence (`nextGateSeq`), taken under the sequence's lock: the write order. */
	seq: number
	/** The build that wrote it; absent on a record written before. */
	judge?: Judge
	/** When it ran, ISO 8601. */
	at: string
	/** HEAD as a full sha: for a hook, the commit it let through, or HEAD when it failed. */
	head: string
	/**
	 * sha256 (hex) of the tree the worktree would commit (for a hook, taken before the commit): HEAD's tree
	 * with the changed and untracked files on top and the deleted ones removed, `.dialecte/` left out.
	 * Committing those changes leaves it as it was (HEAD moves, the tree is the same); a gate record and a
	 * rules record of one tree hold the same hash.
	 */
	stateHash: string
	/** The tdd step, then the configured steps, in run order; for a hook, the steps its summary names. */
	steps: RecordedStep[]
	/** What the run checked; absent on a record written by an older cli, which is never reused. */
	key?: CheckKey
	/** The run answered from the record of `at`, `head` (full sha) and `seq` instead of running its steps. */
	reused?: RecordOrigin
	/** The gate base the run resolved; absent when no scoped step was configured. */
	base?: UsedGateBase
	/** A rehearsal's hook record: it ran in a scratch clone of the repository. */
	origin?: 'rehearsal'
	/** The run spanned a sleep of the machine of this many milliseconds (over 60 s); absent otherwise. */
	sleptMs?: number
}

/** `dialecte-rules.json`: the last `dialecte rules` run on the changed files (a run on named files records nothing). */
export type RulesRecord = {
	/** The build that wrote it; absent on a record written before. */
	judge?: Judge
	/** When it ran, ISO 8601. */
	at: string
	/** HEAD as a full sha. */
	head: string
	/** As `GateRecord.stateHash`. */
	stateHash: string
	files: string[]
	errors: number
	warnings: number
	/** The findings the opt-outs silenced, per rule (as `RulesCheck.allowed`). */
	allowed?: AllowedCounts
}

/** `✓` passed, `!` to look at (skipped, not run, from an older tree, only nits open), `✗` failed. */
export type CardGateStatus = 'passed' | 'warning' | 'failed'

/**
 * One line of the card's `gates` section (`--json`: the card's `gates` array): `<mark> <name>  <detail>`.
 * The lots file's `gates` text is no gate: it is the card's `notes` (absent when the lots file has none).
 */
export type CardGateLine = {
	/** A gate step (`check`, `tdd`), `rules`, `review`, or `gate` when no gate record exists. */
	name: string
	status: CardGateStatus
	/**
	 * After the name: the counts (`1056 passed · 4 skipped`, `397/397`, `0 errors · 0 warnings`), or why it
	 * is not green (`not run here (no skills:check script)`, `never run on this tree`), with
	 * ` (the tree changed since)` when the record's state hash is not the worktree's; empty when nothing
	 * more is said (`✓ build`).
	 */
	detail: string
	/**
	 * The record is of another tree than the worktree's now (` (the tree changed since)`): such a line blocks
	 * the hand-over unless it failed (then it counts as failed). Absent on a record of this tree.
	 */
	stale?: true
	/**
	 * A contrib row's record source, as its detail ends (`rehearsal`, `from <commit>`): the card's one contrib line
	 * says it once. Absent on a gate line, a live row, and a record made at HEAD or a commit HEAD holds.
	 */
	source?: string
	/** A scoped step's line: the selection its record holds (`--json`). */
	selection?: StepSelection
	/** A failed step's line: the whole list of files it named as failing (`--json`). */
	failing?: string[]
}

/**
 * What the card reads of the package's gate config once: the base it reads records at (absent without a scoped
 * step), the command hash of each mode there, or the message of a config the cli cannot run.
 */
export type CardGateConfig = {
	base?: UsedGateBase
	/** Absent when the config cannot be read: no stored record can be told current then. */
	hashes?: ModeCommandHashes
	/** The `GateConfigError` message of a config the cli cannot run. */
	invalid?: string
	/** The refusal of the gate base: a set `dialecte.baseBranch` naming no branch. */
	baseRefusal?: string
	/** False when the package declares its hook list (`dialecte.gate.hook`): its hook's tests are no full suite. */
	hookProvesFull?: boolean
}

/** How a record's gate base reads against the card's: the same, an ancestor of it, or neither. */
export type RecordBaseCheck = 'same' | 'older' | 'moved'

/** A part of the review line with the status it asks for. */
export type ReviewLinePart = { status: CardGateStatus; detail: string }

/** A gate record before the hold: everything but its number and its origin, which the write under the hold sets. */
export type GateRecordDraft = Omit<GateRecord, 'seq' | 'origin' | 'judge'>

/** A drafted gate record, and whether it goes to the store once written. */
export type DraftedGateRecord = { draft: GateRecordDraft; stored: boolean }

/** The record file of each gate record mode in a worktree's git folder, resolved once. */
export type GateRecordPaths = Readonly<Record<GateRecordMode, string>>
