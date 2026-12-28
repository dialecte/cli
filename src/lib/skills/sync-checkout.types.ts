import type { VendorId } from '../models/model-tiers.types.ts'
import type { AgentsFileCheckState } from '../stations/agents-file-check.types.ts'
import type { SkillTargetsParams } from './skill-targets.types.ts'

/** One line a sync says, and the stream it belongs on. */
export type SyncLine = { stream: 'stdout' | 'stderr'; line: string }

export type SyncCheckoutParams = {
	/** The words of `skills sync`. */
	argv: string[]
	cwd: string
	/** To remember in the manifests; undefined leaves what they say. */
	vendor: VendorId | undefined
	/** Absolute path of the running cli's package folder; undefined: its skills are not installed. */
	runningPackage: string | undefined
}

export type SyncCheckoutResult = {
	lines: SyncLine[]
	/** The entries of the targets that no sync installed, left untouched (absolute). */
	leftPaths: string[]
	/** The dependencies of the checkout not installed, whose skills the sync skipped. */
	missingDependencies: readonly string[]
	/** Why the outputs of a linked worktree could not be excluded from git; undefined: nothing failed. */
	notExcluded: string | undefined
	/** What became of the `AGENTS.md` section (`left-alone`: `--no-agents-file`). */
	agentsFile: AgentsFileCheckState | 'left-alone'
}

/**
 * The targets of a linked worktree whose outputs a sync may exclude (none elsewhere), under `prefix` from the top, or
 * why they could not be told.
 */
export type Excludable = { prefix: string; agents: readonly string[] } | { failure: string }

/** A new worktree to sync, and the cli whose skills and command it gets. */
export type BootstrapSkillsParams = SkillTargetsParams & { runningPackage: string }
