import type { DiscoveredSkillSources } from '../src/lib/skills/sync-skills.types.ts'

/** One package folder of a fixture, relative to the temporary root. */
export type PackageSpec = {
	folder: string
	name?: string
	dependencies?: string[]
	skills?: string[]
}

export type DiscoverCase = {
	packages: PackageSpec[]
	/** `[link, target]`, both relative to the root. */
	links?: [string, string][]
	/** Relative to the root. */
	cwd: string
	from?: string
	running?: string
}

export type Discovered = {
	sources: string[]
	missingDependencies: string[]
	ignored: DiscoveredSkillSources['ignored']
	fromRunningPackage: DiscoveredSkillSources['fromRunningPackage']
}
