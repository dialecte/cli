import type { LotEvent } from '../events/event.types.ts'
import type { PackageDeclaration } from '../tdd/package-declaration.types.ts'
import type { SyncOutputs } from '../tdd/tdd.types.ts'
import type { ObjectFolders } from './object-route.types.ts'
import type { StationFileKind } from './station-kind-refusal.types.ts'
import type { LotStateInput } from './store.types.ts'

/** A differing file a station may not write. */
export type StationIssue = {
	file: string
	kind: StationFileKind
	reason: 'kind' | 'not-a-stub'
}

/** What the issues of a station are read from: the trees compared (`toTree` absent: the worktree now). */
export type StationIssuesInput = {
	root: string
	station: string
	fromTree: string
	toTree?: string
	/** The lot's events recorded after `fromTree`. */
	events: readonly LotEvent[]
	declaration: PackageDeclaration
	syncOutputs: SyncOutputs
}

/** What the check of a station is asked with: `run` is the run an end closes, else the running edit station. */
export type StationIssuesCheckParams = {
	input: LotStateInput
	lotFolder: string
	verb: string
	run?: string
	toTree?: string
	/** The folder of the package judged, its files named from it; the lot's worktree when absent. */
	packageRoot?: string
	/** The declaration the caller's run already read: else read when a file differs. */
	declaration?: PackageDeclaration
	/** The lines of a frozen-test refusal: a file they name is not named again. */
	named?: readonly string[]
}

/** What the refusal of a station check over a failed read is made of. */
export type UnreadStationParams = {
	verb: string
	station?: string
	lot: string
	/** The words of the read that failed. */
	problem: string
} & ObjectFolders

/** What `tdd red`, `tdd green` and the hook are answered for the lot's running station, their lines ready to print. */
export type RunningStationCheck =
	| { kind: 'clear' }
	| { kind: 'refused'; lines: string[] }
	| { kind: 'unchecked'; line: string }

/** The two trees of a stretch, among whose added files a test helper is looked for. */
export type HelperSearch = {
	root: string
	fromTree: string
	toTree: string
	declaration: PackageDeclaration
	syncOutputs: SyncOutputs
	files: readonly string[]
}

/** A differing file of a kind the station may not write, before its stub shape is judged. */
export type ForeignFile = { file: string; kind: StationFileKind }

/**
 * Two trees a station is judged between, the events recorded after the first, whether the first stands in for a lost
 * start tree, and whether a later start closed the stretch.
 */
export type Stretch = {
	fromTree: string
	toTree: string
	events: readonly LotEvent[]
	standIn: boolean
	closed: boolean
}

/** What the stretches of a station give: the trees compared, why the others cannot, and the start tree when held. */
export type Stretches = { stretches: Stretch[]; lost: string[]; startTree?: string }
