import type { CardLine } from '../card/card.types.ts'
import type { Keep } from '../cleanup/keep.types.ts'
import type { AgentTime } from '../events/attribute-steps.types.ts'
import type { StationReviews } from '../events/station-reviews.types.ts'
import type { LotTokenTotals, MoneySum } from '../events/token-totals.types.ts'
import type { UncheckedStation } from '../events/unchecked-stations.types.ts'
import type { CardGateLine, CheckKey, GateRecordMode } from '../gate-records/gate-records.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { Profile } from '../profile/profile.types.ts'
import type { QualityStanding } from '../quality/quality.types.ts'
import type { DeclaredCaseEntry, SkippedReceipt, TddReceipt, TestCaseId } from '../tdd/tdd.types.ts'
import type { ListedWorktree } from '../worktree/worktree.types.ts'
import type { HANDOVER_ENTRY_STATES } from './handover.constants.ts'
import type { StrayProcesses } from './stray-processes.types.ts'

/** `dialecte handover <lots.json>`: what the hand-over commits, where, on top of what. */
export type LotsFile = {
	/** Absolute path of the repository (or worktree) the script commits in. */
	repository: string
	/** The branch the script must find checked out. */
	branch: string
	/** The commit the lots go on top of (a sha or a prefix of one). */
	head: string
	/** The gates run before the hand-over, with their real counts: written in the script's header. */
	gates?: string
	lots: Array<LotPlan | MergeLotPlan>
	/** A release hand-over (`handover write --release`): its card requires a green `gate --release` of the tree. */
	release?: boolean
	/**
	 * The branch the lots land on (`handover write --target <branch>`); without it, the resolved base branch at write
	 * time. A lots file written before it is judged against the resolved base branch.
	 */
	target?: string
}

export type LotPlan = {
	/** Files, or folders ending with `/`, relative to the repository. */
	paths: string[]
	/** The commit message: a subject line, then an optional body after a blank line. */
	message: string
}

/**
 * A lot that merges a branch: `handover run` runs `git merge --no-ff --no-commit <branch>`, checks the
 * conflicts against `resolved` (the conflicting files, each with the file holding its resolution, relative to
 * the lots file), copies the resolutions, and commits `message`. `tip` is the branch tip the merge was
 * reviewed at; `tree` (optional) is the tree the merge commit must hold, as `handover run --rehearse` reports it.
 */
export type MergeLotPlan = {
	kind: 'merge'
	branch: string
	tip: string
	/** Each path with the file holding its content, or `null`: the merge removes it (`git rm`). */
	resolved: Record<string, string | null>
	message: string
	tree?: string
}

/** A lot with the changed files its paths cover; a merge lot covers none, it merges `merge`. */
export type ResolvedLot = {
	message: string
	/** Changed files of the lot that exist, sorted. */
	files: string[]
	/** Files of the lot deleted against HEAD, sorted. */
	deletedFiles: string[]
	merge?: MergeLot
}

/**
 * A merge lot as the hand-over recorded it: the tip it merges, the conflicts the merge holds (a trial merge
 * at the write), each resolution with its file and sha256, and the tree the commit must hold (rehearsed).
 */
export type MergeLot = {
	branch: string
	/** The full sha of the reviewed tip. */
	tip: string
	tree?: string
	/**
	 * The full sha of the tree the merge was trial-merged on: HEAD's tree for the first lot, else the tree
	 * the lots before it leave (an earlier merge's trial tree with its resolutions, a plain lot's files as
	 * they are in the working tree on top). The run refuses the lot when HEAD's tree is another one.
	 */
	onTree: string
	/** The conflicting files of the merge, sorted. */
	conflicts: string[]
	/** Every resolved file (a conflict, or a file the lot changes on top of a clean merge), sorted by path. */
	resolutions: MergeResolution[]
}

/**
 * A file of the merge as the lot commits it: its path, the file holding its content and that file's
 * sha256; or removed by the merge.
 */
export type MergeResolution =
	| { path: string; file: string; sha256: string }
	| { path: string; removed: true }

/**
 * What the lots before a merge lot leave, as git objects no ref points to: a commit (for `git merge-tree`
 * and its merge base) and its tree.
 */
export type TrialBase = { commit: string; tree: string }

/** What a trial merge (`git merge-tree`) answers: the merged tree, the conflicting paths and their modes. */
export type TrialMerge = { tree: string; conflicts: string[]; modes: Map<string, Set<string>> }

export type HandoverPlan = {
	repository: string
	branch: string
	/** HEAD as a full sha. */
	head: string
	gates: string | undefined
	lots: ResolvedLot[]
}

/** One lot as the hand-over prints it, so an empty or unexpected diff is visible before the run. */
export type LotSummary = DiffSize & {
	index: number
	subject: string
	fileCount: number
	/** sha256 of the lot's lines in files.sha256: the snapshot the script will check. */
	snapshot: string
}

/** The plan a script is written from, and every reason it is refused (none: it may be written). */
export type PlannedHandover = { plan: HandoverPlan; refusals: string[] }

/** Lines a lot adds and removes against HEAD. */
export type DiffSize = { insertions: number; deletions: number }

/** Files changed and lines added and removed between two trees. */
export type TreeDiffSize = DiffSize & { fileCount: number }

/** A hand-over folder as `handover run` reads it back: the lots file and the snapshot written next to it. */
export type HandoverFolder = {
	/** Absolute path of the folder. */
	folder: string
	lotsFile: LotsFile
	/** Each lot with the files of `files.txt` its paths cover. */
	lots: ResolvedLot[]
	/** `<sha256>  <path>` lines of `files.sha256`. */
	snapshotLines: string[]
	/** sha256 of `lots.json` when the hand-over was written. */
	lotsHash: string
	/** sha256 of `merges.json` when the hand-over was written (a hand-over with a merge lot). */
	mergesHash?: string
}

/** Lots already committed on top of the recorded HEAD, in order; or what else is there. */
export type CommittedLots = {
	/** The commit of each lot found, the first lot first. */
	commits: string[]
	/** What sits on top of the recorded HEAD that is not the next lot (a refusal), if anything. */
	foreign?: string
}

/** One lot on the card. */
export type CardLot = DiffSize & {
	index: number
	fileCount: number
	subject: string
	/** The lot's commit, once committed. */
	commit?: string
	/** Not committed yet. */
	pending?: true
	/** A merge lot: what it merges, its conflicts, the tree it must hold (or that it is not recorded). */
	merge?: string
	/** A merge lot whose tree is not recorded yet: no size until a rehearsal records it. */
	notSized?: true
}

/** Why an argument names no hand-over a verb can read: the exit code and the message, not printed yet. */
export type NamedHandoverRefusal = {
	exitCode: number
	refusal: string
}

/** Who a lock file names: the hand-over's script, its writer's pid and that process's start time (older locks: none). */
export type HandoverLockHolder = {
	script: string
	pid: number | undefined
	started: string | undefined
}

/** The card's `review` row of a READY hand-over: the command that opens it in an editor, and the editor's word. */
export type HandoverReviewRow = {
	/** `dialecte handover review <name>`. */
	command: string
	/** The first word of the editor that command opens (`code`); none when no editor is found. */
	editor?: string
}

/** The card's first word: every gate green, a gate blocking it, every lot committed, or abandoned. */
export type HandoverVerdict = 'READY' | 'BLOCKED' | 'DONE' | 'ABANDONED'

/**
 * What the lot's station events say it cost (the card's `usage` row, 33L0 section 8): the tokens as the report sums
 * them, the distinct agents, the station runs, the agent time as the report gives it, the money per currency.
 */
export type HandoverUsage = {
	tokens: LotTokenTotals
	agents: number
	runs: number
	agentTime: AgentTime
	money: MoneySum[]
}

/** What a person reviews before running a hand-over, and sees again at its end. */
export type HandoverCard = {
	/** The main checkout of the repository. */
	repository: string
	/** Where the lots are committed (the main checkout, or a linked worktree of it). */
	worktree: string
	/** The worktree's index when its folder is numbered (`0171-cli-x` → `0171`): the title shows it. */
	index?: string
	branch: string
	head: string
	/** After a run: the new tip of the branch (the card shows `HEAD base → tip`). */
	tip?: string
	/**
	 * `ABANDONED` when `handover abandon` marked it, `DONE` once every lot is committed, else `BLOCKED` when a
	 * gate failed or ran on another tree or the target branch moved past it (`targetLine`), else `READY`.
	 */
	verdict: HandoverVerdict
	/** The gate lines that failed, by name, in card order. */
	failedGates: string[]
	/** The gate lines recorded on another tree than the worktree's now (not failed), by name, in card order. */
	otherTreeGates: string[]
	/**
	 * The `!` line under the verdict when the target branch moved past the hand-over, or has no ref (the card is
	 * BLOCKED): what to do, as the `target` guard says it.
	 */
	targetLine?: string
	/** The target branch that moved past the hand-over: its ref, its tip (full sha), the commits the hand-over lacks. */
	targetMoved?: { branch: string; ref: string; tip: string; behind: number }
	/**
	 * The processes working in the worktree, on a READY or BLOCKED card of `handover show <one>`: left behind (a
	 * failed `processes` gate line), the person's tools, why the list is not known. Absent elsewhere.
	 */
	processes?: StrayProcesses
	/** The entries a person must read: revised receipts, gone test files, unused lot file entries. */
	declarations: number
	/** The gate steps (the latest record of each) and the review, one line each. */
	gates: CardGateLine[]
	/** The package's profile: a contributor's card holds the `contrib` section. */
	profile: Profile
	/** A contributor's contrib rows (the rules, the package steps, release, mutation), one line each; none for a consumer. */
	contrib?: CardGateLine[]
	/**
	 * The lots file's `gates` text: the agent's caveats for the person about to run; absent when the lots file
	 * has none and on the card a real run prints after it.
	 */
	notes?: string
	/**
	 * The test receipts for the reviewer, as the card's tdd lines: the lot's exemption, the counts, the
	 * accepted reasons, the entries to read, the flags.
	 */
	tdd?: CardLine[]
	lots: CardLot[]
	/** The merges of the hand-over, one line each: the tip merged, the conflicts resolved, the tree. */
	merges?: string[]
	/** READY only: how to open the hand-over in an editor (its `review` row). */
	review?: HandoverReviewRow
	/** The command that runs the hand-over, with its absolute `cd`. */
	command: string
	/** Every lot is committed: the card says done instead of the command. */
	done?: boolean
	/** The hand-over's registered name; absent for a folder with no entry in the store. */
	name?: string
	/** The hand-over folder (absolute): the footer names it when the hand-over has no entry in the store. */
	folder?: string
	/** The lot's usage: present only when the hand-over folder is a lot folder holding a station event. */
	usage?: HandoverUsage
	/** Who ran the lot's judging ends (the card's `reviews` row): present only when it holds a judging end. */
	stationReviews?: StationReviews
	/** The station events not checked (the card's `not checked` rows): present only when the lot holds one. */
	uncheckedStations?: UncheckedStation[]
	/** Where the last base-aware record stands for the worktree's tree: the card's `quality` row and section. */
	quality?: CardQuality
}

/** The card's quality: the record's standing, and its base as the card shows it (a short commit). */
export type CardQuality = { standing: QualityStanding; short: string }

/** The card as `--json` answers it: the tdd lines as plain text, every other field as the card holds it. */
export type HandoverCardData = Omit<HandoverCard, 'tdd'> & { tdd?: string[] }

/** Where a hand-over stands, from the branch it commits on. */
export type HandoverState =
	| 'pending'
	| 'partly committed'
	| 'committed'
	| 'stale: HEAD moved by something else'
	| 'repository missing'
	| 'abandoned'
	| 'legacy script, state unknown'

/** The state an entry of the store records: as last written, read only once its folder is gone. */
export type HandoverEntryState = (typeof HANDOVER_ENTRY_STATES)[number]

/**
 * An entry of the store (`<name>.json`): the hand-over folder (absolute, as written), the lots file's branch
 * and repository, when the hand-over was written (ISO time), and its state as last recorded.
 */
export type HandoverStoreEntry = {
	folder: string
	branch: string
	worktree: string
	/** The worktree's index when its folder is numbered: `handover show <index>` finds the entry by it. */
	index?: string
	written: string
	state: HandoverEntryState
	/** When `lot close` closed its worktree (ISO 8601): a later close says `already closed`, nothing else does. */
	closed?: string
}

/** An entry of the store with its name. */
export type StoreEntry = HandoverStoreEntry & { name: string }

/** Where a registered hand-over stands in a listing of the store: its folder's state, or `gone` without it. */
export type RegisteredState = HandoverState | 'gone'

/** Where a name of the store sorts among the names of its branch: its date, then its counter (1 without one). */
export type StoreNameRank = { date: string; counter: number }

/** One line of `handover list`. */
export type HandoverListing = {
	folder: string
	repository: string
	worktree: string
	branch: string
	/** Undefined for a legacy folder (no lots file). */
	lots: number | undefined
	/** Milliseconds since the hand-over was written. */
	age: number
	state: HandoverState
}

/** Prints one progress line of a running hand-over. */
export type WriteLine = (line: string) => void

/** A guard's verdict: a short detail on its line, and the lines that explain a refusal. */
export type GuardVerdict = {
	ok: boolean
	/** The run goes on, and the line is marked `!`: a refusal a rehearsal tolerates. */
	warning?: true
	/** The exit code of a run this guard refuses (`handover run`); 1 when absent. */
	exitCode?: 2
	detail: string
	lines?: string[]
}

/**
 * Where the target branch stands against a hand-over: nothing to judge (`skip`), its tip held by the hand-over's
 * `head` or a merge lot (`held`), not held (`moved`: `behind` commits of the target not in the hand-over; `resuming`
 * when some lots are committed already), or no target branch to judge (`missing`, the refusal to print).
 */
export type TargetVerdict =
	| { kind: 'skip' }
	| { kind: 'held'; branch: string; ref: string }
	| {
			kind: 'moved'
			branch: string
			ref: string
			tip: string
			behind: number
			resuming: boolean
	  }
	| { kind: 'missing'; refusal: string }

/** Where the guards leave a run: the full recorded HEAD and the lots committed already. */
export type GuardedRun = { head: string; commits: string[] }

/** A run a guard refused (its lines written): the exit code of the failed guard, 1 unless it set one. */
export type GuardRefusal = { exitCode: 1 | 2 }

/** Brings `node_modules` to the lock of the repository at `root`: its exit code and what it printed. */
export type Installer = (params: {
	root: string
}) => Promise<{ exitCode: number | undefined; output: string }>

/** A file the lock sync writes over with its staged copy while it installs: its working and staged bytes. */
export type InstallFile = {
	file: string
	/** Absolute path of the working copy. */
	path: string
	/** The working copy's bytes; undefined when there is none. */
	working: Buffer | undefined
	/** The index's bytes; undefined when the index holds none. */
	staged: Buffer | undefined
}

/** A package entry of a staged `package-lock.json`, as the lock sync reads it. */
export type StagedLockEntry = {
	version?: string
	link?: boolean
	/** The package has an install script, which the lock sync does not run. */
	hasInstallScript?: boolean
} & Record<string, unknown>

/** A case's last proof, as the card's tdd counts read it: still red, proven red → green, unchanged, kept. */
export type TddProof = 'red' | 'proven' | 'unchanged' | 'kept'

/** An accepted or revised receipt with the lot file entry that names its case. */
export type DeclaredReceipt = { receipt: TddReceipt; entry: DeclaredCaseEntry }

/** A case of the change with the receipts the read rule skips (`countingReceipts`), for the card's entries to read. */
export type CaseSkippedReceipts = { testCase: TestCaseId; skipped: SkippedReceipt[] }

/**
 * Whether a gate may run while the repository's hand-over lock is held: free (no lock), under the hand-over
 * written for this repository (its folder), or refused (why).
 */
export type HandoverHold =
	| { held: false }
	| { held: true; folder: string }
	| { held: true; refusal: string }

/** A real `handover run` in progress, as its folder's marker names it. */
export type HandoverRunMarker = {
	pid: number
	startedAt: string
	/** The run's process start time as `processStartTime` reads it; absent when none could be read. */
	startTime?: string
}

/** What `handover abandon` writes in the folder: when the hand-over was abandoned (ISO time). */
export type HandoverAbandonedMarker = { at: string }

/** The links a rehearsal made beside its clone, and the lines saying what it linked and what it could not. */
export type RehearsalLinks = {
	links: string[]
	lines: string[]
	/** The dependency paths whose target the repository side lacks: not linked. */
	missing: string[]
	/** The dependency paths that leave the rehearsal folder: not linked. */
	leaving: string[]
}

/** What a rehearsal decides for one lot: rehearse it in a scratch clone, or reuse a green record of its tree. */
export type RehearsalDecision = {
	/** The lot's number, from 1. */
	lot: number
	/** The tree the lot's commit will leave. */
	tree: string
	decision: 'reused' | 'rehearsed'
	reason: string
	/** The record reused. */
	record?: { mode: GateRecordMode; at: string; head: string }
	/** A contributor's lot whose tree has no green contrib record: the rehearsal runs `dialecte contrib` in the clone. */
	contrib?: 'run'
}

/** A rehearsal's decision for a lot, before its number and tree are added. */
export type LotDecision = Omit<RehearsalDecision, 'lot' | 'tree'>

/** What every lot's decision of a rehearsal reads: the repository, what the tree locks, the commands, the hook. */
export type RehearsalPlanContext = {
	root: string
	/** The branch the hand-over commits on. */
	branch: string
	/** What the lot's tree locks, and the `file:` dependencies (`readTreeKey`). */
	treeKey: Pick<CheckKey, 'lockHash' | 'linked'>
	/** False when the package declares its hook list (`dialecte.gate.hook`): a hook record then proves no full suite. */
	hookProvesFull: boolean
	/**
	 * The command hash a record of each mode must hold to be reused, at the hand-over base; `release` only when the
	 * release list covers `full` (its scoped steps against the empty tree).
	 */
	commands: { full: string; hook: string; release?: string }
	/** The hand-over base a record's own base must equal; absent when no gate list holds a scoped step. */
	base?: string
	/** What the commit hook's text names that stages files, if anything. */
	stages: string | undefined
}

/** What every lot's plan context shares: the repository, the branch, the worktree's package.json. */
export type SharedPlanContext = Pick<RehearsalPlanContext, 'root' | 'branch' | 'base'> & {
	/** The worktree's package.json: a lot tree that holds none is read with it. */
	packageJson: PackageJson
}

/** The tree a lot of a hand-over starts from and the tree its commit will hold. */
export type LotTree = { before: string; tree: string }

/** Whether the repository's own cli runs hand-overs (`handover run --probe`), within `timeout` milliseconds. */
export type HandoverProbe = (params: { root: string; timeout: number }) => boolean

/** What the repository's own cli answered to the probe: it runs hand-overs, lacks them, is absent, or did not answer in time. */
export type RepositoryCliAnswer = 'runs' | 'lacks' | 'absent' | 'timed-out'

/**
 * A callback a test injects to force an order of two writers: called between a check and the write that
 * follows it (or between a name's pick and its write), so the other writer can act in that gap.
 */
export type InterleavingSeam = () => void

/** A rehearsal's workspace: the repository's main checkout and its `.worktrees/` (the pool and the trash). */
export type RehearsalPool = { main: string; worktreesFolder: string }

/**
 * Where rehearsal clones are made now (`scratchRoot`), and the short POSIX root `/tmp` where the default hook folders
 * and earlier cli versions' clones are (`formerScratchRoot`; on Windows the system's temporary folder).
 */
export type ScratchRoots = {
	scratchRoot: string
	formerScratchRoot: string
	scratchFolderRoot: string
}

/**
 * What `lot close` closes for one argument: an unknown argument (its own outcome); a hand-over entry (its
 * worktree and branch, the store lot whose landing it closes by); or a store lot (its own worktree and branch, the
 * entry registering its folder when it has one, its state once settled: no registry entry is needed nor created).
 * `worktree` is the registered worktree at its path (none when gone, or only one in the trash or the pool).
 */
export type CloseTarget =
	| { kind: 'unknown'; argument: string; entry: undefined; worktree: undefined }
	| {
			kind: 'entry'
			argument: string
			entry: StoreEntry
			worktreePath: string
			branch: string
			worktree: ListedWorktree | undefined
			lotFolder: string | undefined
	  }
	| {
			kind: 'lot'
			argument: string
			lotFolder: string
			lot: string
			entry: StoreEntry | undefined
			worktreePath: string | undefined
			branch: string | undefined
			worktree: ListedWorktree | undefined
			lotState: 'committed' | 'canceled' | undefined
	  }

/**
 * A hand-over's place among those reaching a worktree `lot close` moves, for its catch-up head: the `sibling` (any but
 * the first), the owner, the `sole-owner` (no other committed or abandoned hand-over reaches the worktree: the hook record is its).
 */
export type CatchUpRole = 'sibling' | 'owner' | 'sole-owner'

/**
 * What `lot close` did with one named hand-over: closed (`already` when an earlier close did it: the registry
 * entry says so, nothing moved now; `dropped` the line naming commits only its branch's reflog holds now), or kept
 * with why. `landed` when a lot whose hand-over was committed outside its folder, its branch on the target branch,
 * names the worktree: the line that says why that lot reads committed.
 */
export type CloseOutcome = { handover: string; landed?: string } & (
	| {
			closed: true
			already?: true
			dropped?: string
			/** For `already`: the other id of the same lot (its entry, or the lot an entry names), when it differs. */
			also?: string
	  }
	| Keep
)

/**
 * One outcome of `lot close`, with the folders it sent to the trash (by name) and where the parked
 * `node_modules` went (`pooled in <entry>` or `trashed: <why not parked>`; none when nothing was to park).
 */
export type CloseResult = {
	outcome: CloseOutcome
	moved: string[]
	nodeModules?: string
	/** Where the closed worktree lies in the trash until git's background removal. */
	trashed?: string
}
