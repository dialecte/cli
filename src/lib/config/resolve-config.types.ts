import type {
	ConfigFinding,
	ConfigKeySpec,
	ConfigValue,
	PolicyBoundEntry,
	PolicyIdentity,
	RepositorySettingsFiles,
	ResolvedConfig,
} from './config.types.ts'

/** A finding with whether every reader refuses it (D6) or only `check` reports it (an unknown key). */
export type ConfigCheck = { finding: ConfigFinding; refused: boolean }

/** What one file brings: its checks and the values it would give (none when the file is refused whole). */
export type ConfigLayerRead = { checks: ConfigCheck[]; candidates: ConfigValue[] }

/** What the policy layer brings to a resolution: its checks and candidates, its identity and bounds, and whether it failed. */
export type PolicyLayerRead = {
	read: ConfigLayerRead
	policy?: PolicyIdentity
	bounds: PolicyBoundEntry[]
	failed: boolean
}

/** A resolution with the files git located for it (undefined when neither the policy nor the personal layer was resolved). */
export type ResolvedConfigWithFiles = {
	resolved: ResolvedConfig
	settingsFiles: RepositorySettingsFiles | undefined
}

/** The keys a resolution runs on (the broken ones left out) and the findings of the registry itself. */
export type ComposedRegistry = { keys: ConfigKeySpec[]; findings: ConfigFinding[] }

/** The value of every key resolved, and the keys of the personal layer among them. */
export type RankedValues = { values: ConfigValue[]; personal: Set<string> }
