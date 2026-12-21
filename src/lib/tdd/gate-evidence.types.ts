import type { GateListName } from '../gate/gate-config.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { TestsRecordGate } from './tests-record.types.ts'

/**
 * Which gate lists can fold a gate part for the lot: `folds` holds the lists, in `fast`, `full`, `release` order, whose
 * run can record counts for the change's test files; `first` is `folds[0]`; `releaseWholeSuite` is true when the release
 * list's counting step runs the whole suite, so an empty part of another list is cleared by running it.
 */
export type FoldingMode = {
	first: GateListName
	folds: readonly GateListName[]
	releaseWholeSuite: boolean
}

/** What the reason on a gate part is read from; the change's test files are `undefined` when its base did not resolve. */
export type GateEvidenceReasonParams = {
	/** The lot's gate part, absent when its tests record holds none. */
	gate: TestsRecordGate | undefined
	/** The tree of the committed HEAD, as the parts name theirs. */
	treeHash: string
	/** The test files the change holds, from its lot base. */
	testFiles: readonly string[] | undefined
	/** `undefined` when no gate list can fold a part. */
	folding: FoldingMode | undefined
	worktree: string
	lot: string
}

/** What `gateEvidenceRefusalOf` reads: the lot, its folder and worktree, and the package's manifest. */
export type GateEvidenceRefusalParams = {
	lotFolder: string
	worktree: string
	lot: string
	packageJson: PackageJson
}

/** What the empty route reads: the mode of the part that judged no test file and the lists that fold. */
export type EmptyRouteParams = {
	mode: TestsRecordGate['mode']
	folding: FoldingMode
}
