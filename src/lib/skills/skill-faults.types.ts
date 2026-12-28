/** One thing wrong with a skill of a synced folder. */
export type SkillFault = {
	kind: 'lacks' | 'stale'
	/** The skill's name when lacking, else the stale item. */
	text: string
	/** False where a sync would leave the entry as it is: the user's own. */
	syncClears: boolean
}

/** The station agent files a sync of this vendor would write: not there, or listed with other text. */
export type StationAgentFaults = { missing: string[]; stale: string[] }

/** What a station start finds of a worktree's skills. */
export type SkillsStartCheck =
	| { kind: 'fine' }
	/** The syncs clear `faults`: of each, its `--agent` value and the options after `--no-agents-file`. */
	| {
			kind: 'out-of-sync'
			worktree: string
			faults: string
			syncs: { targets: string; options: string }[]
	  }
	/** No command here is known to clear what stopped the reading. */
	| { kind: 'unjudged'; worktree: string; reason: string }
