import type { CommandResult } from '../lib/command-result.types.ts'
import type { HostAdapter } from '../lib/host/host.types.ts'
import type { MetLotsSettled } from '../lib/landing/met-lots.types.ts'
import type {
	OwnCommitHookSeams,
	WriteGitConfigFunction,
} from '../lib/landing/own-commits.types.ts'
import type { RiskDerivation } from '../lib/risk/risk.types.ts'
import type { SettingsPin } from '../lib/settings-pin/settings-pin.types.ts'
import type { BriefEffort, CheckedBrief } from '../lib/store/brief.types.ts'
import type { CarrySource } from '../lib/store/carry-source.types.ts'
import type { KeepLine } from '../lib/store/keep-decisions.types.ts'
import type { ScenarioStep, ScenarioTable } from '../lib/store/scenarios.types.ts'
import type { SignerLine } from '../lib/store/signer-policy.types.ts'
import type { SynchronousPause } from '../lib/store/store.types.ts'
import type { BackgroundSpawner, ProcessFolder } from '../lib/worktree/worktree.types.ts'

/** The scenario a `--simulate` start copies into its lot: its name and its steps. */
export type Simulation = { name: string; steps: readonly ScenarioStep[] }

/** The function that makes a hard link, as `fs.linkSync` has it (the tests stand in for it). */
export type LinkFunction = (existingPath: string, newPath: string) => void

/** The function that makes the worktree, as `addWorktree` has it (the tests stand in for it). */
export type AddWorktreeFunction = (params: {
	repository: string
	branch: string
	from?: string
	index?: string
	now: Date
}) => { worktree: string } | string

/** The function that makes the `.dialecte/lot` link, as `fs.symlinkSync` has it (target, then path; the tests stand in for it). */
export type SymlinkFunction = (target: string, path: string) => void

/** The bytes free on the volume of `path`, as `readDiskFree` reads them; undefined when it cannot be read. */
export type ReadDiskFreeFunction = (params: { path: string }) => number | undefined

/** What the tests inject into `startLot`: each step of the start that a test needs to fail or to interleave. */
export type StartSeams = {
	/** The hard-link function of the probe (D6). */
	link?: LinkFunction
	/** The worktree maker; it returns the refusal text, or throws. */
	addWorktree?: AddWorktreeFunction
	/** The function that makes the `.dialecte/lot` link, once the worktree exists. */
	symlink?: SymlinkFunction
	/** Called between the pick of the index and the creation of its claim (`claimWorktreeIndex`'s `afterPick`). */
	afterClaimPick?: () => void
	/** Called just before the lot folder is published (`publishLotFolder`), once the store list holds the store. */
	beforePublish?: () => void
	/** The scenarios a `--simulate` start copies from; the built-in table when left out. */
	scenarios?: ScenarioTable
	/**
	 * What the overlap check pauses with (milliseconds) before its one re-read of a lot whose only evidence of
	 * `canceled` is `abandoned.json` (33S section 4, the residual seam of row 2).
	 */
	pause?: SynchronousPause
	/** Where a met lot's landing is asked when git cannot tell; the repository's host, made only then, when left out. */
	host?: HostAdapter
	/** The `git --version` line the own-commit recording reads; real git when left out. */
	readGitVersion?: OwnCommitHookSeams['readGitVersion']
	/** The git config writer of the own-commit recording; real git when left out. */
	writeGitConfig?: WriteGitConfigFunction
	/** Starts the sweep's background removals; a detached process when left out. */
	spawner?: BackgroundSpawner
	/** Lists the processes and their working folders for the sweep; a throw is "not known". */
	listProcesses?: () => ProcessFolder[] | string
	/** Where a link may reach a swept worktree; this machine's scratch roots when left out. */
	scratchRoots?: readonly string[]
	/** The disk reading of the floor; `readDiskFree` when left out. */
	diskFree?: ReadDiskFreeFunction
}

/**
 * The worktree and its link made; the worktree made and why its link was not (the lot goes on, `status` reports the
 * link missing); both with the note of a lot whose own commits are not recorded (an older git, a configuration that
 * cannot be written); or why the worktree was not made (the lot then holds a `failed` transition).
 */
export type LotWorktreeResult =
	| { worktree: string; link: string; recordingNote?: string }
	| { worktree: string; linkRefused: string; recordingNote?: string }
	| { failed: string }

/** Where a lot's effort came from: `--effort`, the brief, the terminal's answer, or the scope's risk class. */
export type StartEffortSource = 'flag' | 'brief' | 'asked' | 'risk'

/** The effort of a start and where it came from. */
export type StartEffort = { level: BriefEffort; source: StartEffortSource }

/** `--by` and `--reason`, given together: who let the effort be and why. */
export type StartGoAhead = { by: string; reason: string }

/** A start checked up to its effort: what `finishStart` needs once the effort is known (asked or not). */
export type PreparedStart = {
	brief: CheckedBrief
	/** Where the command runs from: the sweep keeps a worktree it stands in. */
	runFrom: string
	/** The brief path as the command was given it. */
	briefPath: string
	worktreesFolder: string
	simulation: Simulation | undefined
	json: boolean
	dryRun: boolean
	now: Date
	seams: StartSeams
	effortFlag: BriefEffort | undefined
	goAhead: StartGoAhead | undefined
	/** The start's words as typed, for the line a refused session hands a person. */
	line: SignerLine
	/** The class of the brief's scope over the repository's declared list. */
	derivation: RiskDerivation
	/** The shared areas the start read once (the base's through git, the main checkout's): class and design need use them. */
	declaredHigh: string[]
	/** `--on <lot>`: the open lot the start sits on, and its branch tip the lot's branch starts at. */
	stack: StartStack | undefined
	/** The first `keep` line of a start with `--keep` or a brief `keep` (KEEP 3.4); none without. */
	keep: KeepLine | undefined
	/** `--from <lot>`: the canceled lot the start carries receipts from, as checked; none without. */
	carry: CarrySource | undefined
	/** The settings of the brief's repository as checked, for the lot's pin; none for a simulated start. */
	settings: SettingsPin | undefined
	/** What the settle of the lots the scope met found (FIX-start-settles-landed); none when none was met. */
	settle: MetLotsSettled | undefined
}

/** The pin a real start writes: the settings as checked, the lot's name and its store. */
export type StartSettings = { pin: SettingsPin; lot: string; store: string }

/** The parent of a stacked start (`--on`): its lot name. Where the lot forks is read from git when it lands. */
export type StartStack = { parent: string }

/** A prepared start, or the exit that ended it before its effort was known. */
export type PrepareStartResult = { prepared: PreparedStart } | { exit: CommandResult }

/** What a start prints and records of its effort: the effort, the class, the go-ahead, the printed lines. */
export type StartRisk = {
	effort: StartEffort
	derivation: RiskDerivation
	goAhead: StartGoAhead | undefined
	lines: string[]
}
