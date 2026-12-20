import { join } from 'node:path'

import { checkConfigEntry } from './check-config-entry.ts'
import { composeRegistry } from './compose-registry.ts'
import { CONFIG_KEYS } from './config-keys.constants.ts'
import {
	CONFIG_LAYERS,
	CONFIG_REPOS_KEY,
	CONFIG_SOURCE_RANKS,
	DUPLICATE_REPOS_ENTRY_PROBLEM,
	CONFIG_FILE_KINDS,
	CONFIG_FILE_LAYERS,
	FLAG_NOT_ALLOWED_PROBLEM,
	FLAG_NOT_PERSONAL_PROBLEM,
	PROJECT_CONFIG_FILE_NAME,
} from './config.constants.ts'
import { personalConfigFileOf } from './personal-config-file-of.ts'
import { boundChecksOf } from './policy-bounds.ts'
import { readConfigFile } from './read-config-file.ts'
import { readPolicyFile } from './read-policy-file.ts'
import { registryProblemsOf } from './registry-problems.ts'
import { normalizeRepoKey, repoKeyOf } from './repo-key-of.ts'
import { repositorySettingsFilesOf } from './repository-settings-files.ts'
import { sourcesOf } from './sources-of.ts'

import type {
	ConfigContext,
	ConfigEntry,
	ConfigFlagValue,
	ConfigKeySpec,
	ConfigClass,
	ConfigFileKind,
	ConfigRepoEntry,
	ConfigSource,
	ConfigSourceKind,
	ConfigValue,
	ConfigLayer,
	PolicyBoundEntry,
	PolicyIdentity,
	ResolvedConfig,
} from './config.types.ts'
import type { ConfigCheck, ConfigLayerRead } from './resolve-config.types.ts'

/** The checks of a list of entries and the values of those accepted, each with the source `sourceOf` gives. */
function readEntries(params: {
	entries: readonly ConfigEntry[]
	file: string
	layer: ConfigClass
	source: ConfigSourceKind
	keys: readonly ConfigKeySpec[]
	sourceOf: (entry: ConfigEntry) => ConfigSource | undefined
}): ConfigLayerRead {
	const checks: ConfigCheck[] = []
	const candidates: ConfigValue[] = []
	for (const entry of params.entries) {
		const result = checkConfigEntry({ ...params, entry })
		const source = params.sourceOf(entry)
		if (result.verdict === 'accepted') {
			if (source !== undefined) candidates.push({ key: entry.key, value: entry.value, source })
			continue
		}
		const finding = { file: params.file, line: entry.line, key: entry.key, problem: result.problem }
		checks.push({ finding, refused: result.verdict === 'refused' })
	}
	return { checks, candidates }
}

/**
 * The `repos:` entries of a file: each entry's checks and values (only this repository's); a second entry naming
 * an already-seen repository gets a finding (D14) and is never used.
 */
function readRepos(params: {
	repos: readonly ConfigRepoEntry[]
	file: string
	layer: ConfigLayer
	keys: readonly ConfigKeySpec[]
	repoKey: string | undefined
	platform: NodeJS.Platform
}): ConfigLayerRead[] {
	const { file } = params
	const seen = new Set<string>()
	return params.repos.map((repoEntry) => {
		const repo = normalizeRepoKey({ key: repoEntry.repo, platform: params.platform })
		const duplicate = seen.has(repo)
		seen.add(repo)
		const matches = !duplicate && repo === params.repoKey
		const read = readEntries({
			entries: repoEntry.entries,
			file,
			layer: params.layer,
			source: 'repo',
			keys: params.keys,
			sourceOf: (entry) => (matches ? { kind: 'repo', file, line: entry.line, repo } : undefined),
		})
		if (!duplicate) return read
		const finding = {
			file,
			line: repoEntry.line,
			key: CONFIG_REPOS_KEY,
			problem: DUPLICATE_REPOS_ENTRY_PROBLEM.replace('{repo}', repoEntry.repo),
		}
		return { ...read, checks: [{ finding, refused: false }, ...read.checks] }
	})
}

/**
 * What one file of `layer` brings: its findings, in line order, and its values; a file with a file finding gives
 * no value (D6).
 */
function readLayer(params: {
	file: string
	kind: ConfigFileKind
	keys: readonly ConfigKeySpec[]
	repoKey: string | undefined
	platform: NodeJS.Platform
}): ConfigLayerRead {
	const { file, kind, keys } = params
	const layer = CONFIG_FILE_LAYERS[kind]
	const read = readConfigFile({ file, layer: kind })
	if (read.missing) return { checks: [], candidates: [] }
	const fileChecks = read.findings.map((finding) => ({ finding, refused: true }))
	const top = readEntries({
		entries: read.entries,
		file,
		layer,
		source: kind,
		keys,
		sourceOf: (entry) => ({ kind, file, line: entry.line }),
	})
	const repos = readRepos({ ...params, layer, repos: read.repos })
	const parts = [top, ...repos]
	const candidates = fileChecks.length > 0 ? [] : parts.flatMap((part) => part.candidates)
	const checks = [...fileChecks, ...parts.flatMap((part) => part.checks)].sort(
		(left, right) => left.finding.line - right.finding.line,
	)
	return { checks, candidates }
}

/**
 * What the policy file brings: its file-level findings (refused, no value, `failed`), else its bounds and, when the
 * `policy` layer resolves, its settings judged as policy entries; an entry of a registry key the narrowed `keys`
 * leave out is not judged.
 */
function readPolicyLayer(params: {
	file: string | undefined
	keys: readonly ConfigKeySpec[]
	judgeSettings: boolean
}): {
	read: ConfigLayerRead
	policy?: PolicyIdentity
	bounds: PolicyBoundEntry[]
	failed: boolean
} {
	const empty = { read: { checks: [], candidates: [] }, bounds: [], failed: false }
	if (params.file === undefined) return empty
	const read = readPolicyFile({ file: params.file })
	if (read.missing) return empty
	if (read.findings.length > 0 || read.digest === undefined)
		return {
			read: {
				checks: read.findings.map((finding) => ({ finding, refused: true })),
				candidates: [],
			},
			bounds: [],
			failed: true,
		}
	const { file } = read
	const judged = read.settings.filter(
		(entry) =>
			params.judgeSettings &&
			(params.keys.some((spec) => spec.key === entry.key) ||
				!CONFIG_KEYS.some((spec) => spec.key === entry.key)),
	)
	const entries = readEntries({
		entries: judged,
		file,
		layer: 'policy',
		source: 'policy',
		keys: params.keys,
		sourceOf: (entry) => ({ kind: 'policy', file, line: entry.line }),
	})
	const checks = [...entries.checks].sort((left, right) => left.finding.line - right.finding.line)
	return {
		read: { checks, candidates: entries.candidates },
		policy: { file, digest: read.digest },
		bounds: read.bounds,
		failed: false,
	}
}

/** The files to read in order, each with its kind: a file with no place (no repository) is left out. */
function fileOfKindOf(
	params: Record<ConfigFileKind, string | undefined>,
): { file: string; kind: ConfigFileKind }[] {
	return CONFIG_FILE_KINDS.flatMap((kind) => {
		const file = params[kind]
		return file === undefined ? [] : [{ file, kind }]
	})
}

/** The candidate a key's variable gives: its text when set and not empty, from the `environment` source. */
function environmentCandidatesOf(params: {
	keys: readonly ConfigKeySpec[]
	environment: ConfigContext['environment']
}): ConfigValue[] {
	return params.keys.flatMap((spec) => {
		const text = spec.environment === undefined ? undefined : params.environment[spec.environment]
		return spec.environment === undefined || text === undefined || text === ''
			? []
			: [
					{
						key: spec.key,
						value: text,
						source: { kind: 'environment', variable: spec.environment },
					},
				]
	})
}

/** Why a flag may not set `spec`, undefined when it may. */
function flagRefusalOf(spec: ConfigKeySpec): string | undefined {
	if (spec.layer !== 'personal') return FLAG_NOT_PERSONAL_PROBLEM.replace('{key}', spec.key)
	if (!sourcesOf(spec).includes('flag')) return FLAG_NOT_ALLOWED_PROBLEM.replace('{key}', spec.key)
	return undefined
}

/** The checks of the flags given and the candidates of those accepted, from the `flag` source. */
function flagsOf(params: {
	flags: readonly ConfigFlagValue[]
	keys: readonly ConfigKeySpec[]
}): ConfigLayerRead {
	const checks: ConfigCheck[] = []
	const candidates: ConfigValue[] = []
	for (const { key, value, flag } of params.flags) {
		const spec = params.keys.find((candidate) => candidate.key === key)
		if (spec === undefined) continue
		const refusal = flagRefusalOf(spec)
		const problem = refusal ?? spec.problemOf(value)
		if (problem === undefined) {
			candidates.push({ key, value, source: { kind: 'flag', flag } })
			continue
		}
		const text = refusal ?? `'${key}' ${problem}`
		checks.push({ finding: { file: flag, line: 0, key, problem: text }, refused: true })
	}
	return { checks, candidates }
}

/** The value of one key: the candidate of the highest source (D5). */
function valueOf(params: {
	spec: ConfigKeySpec
	candidates: readonly ConfigValue[]
}): ConfigValue | undefined {
	const ofKey = params.candidates.filter((candidate) => candidate.key === params.spec.key)
	for (const kind of CONFIG_SOURCE_RANKS) {
		const found = ofKey.find((candidate) => candidate.source.kind === kind)
		if (found !== undefined) return found
	}
	return undefined
}

/**
 * Every effective value with its source, in registry order (D5: per top-level key the highest source wins whole,
 * by `CONFIG_SOURCE_RANKS`; only a personal key reads the environment, the registry rule refuses any other), the refusals every reader makes (D6) and the findings `check` reports (the refusals
 * plus the unknown keys), in file order (the project file, then the personal file; inside a file, line order).
 * `layers` (default both) limits the files read and the keys resolved: without `personal`, no repository key.
 */
export function resolveConfig(context: ConfigContext): ResolvedConfig {
	const composed = composeRegistry({
		base: context.keys ?? CONFIG_KEYS,
		packs: context.packs ?? [],
	})
	const baseFindings = registryProblemsOf({ keys: composed.keys })
	const registryFindings = [...baseFindings, ...composed.conflicts]
	const broken = new Set(baseFindings.map((finding) => finding.key))
	const keys = composed.keys.filter((spec) => !broken.has(spec.key))
	const layers = context.layers ?? CONFIG_LAYERS
	const projectFile = join(context.root, PROJECT_CONFIG_FILE_NAME)
	const personalFile = personalConfigFileOf(context)
	const repoKey = layers.includes('personal')
		? repoKeyOf({ root: context.root, platform: context.platform })
		: undefined
	const repo = repoKey && { key: repoKey.key, from: repoKey.from }
	const layerOf = { keys, repoKey: repo?.key, platform: context.platform }
	const settingsFiles =
		layers.includes('policy') || layers.includes('personal')
			? repositorySettingsFilesOf({ root: context.root })
			: {}
	const files = fileOfKindOf({
		project: projectFile,
		personal: personalFile,
		local: layers.includes('personal') ? settingsFiles.localFile : undefined,
	})
	const reads = files
		.filter((entry) => layers.includes(CONFIG_FILE_LAYERS[entry.kind]))
		.map((entry) => readLayer({ ...layerOf, ...entry }))
	const policyLayer = readPolicyLayer({
		file: settingsFiles.policyFile,
		keys,
		judgeSettings: layers.includes('policy'),
	})
	const resolved = keys.filter((spec) => layers.includes(spec.layer))
	const flagRead = flagsOf({ flags: context.flags ?? [], keys })
	const candidates = [
		...reads.flatMap((read) => read.candidates),
		...policyLayer.read.candidates,
		...flagRead.candidates,
		...environmentCandidatesOf({ keys: resolved, environment: context.environment }),
	]
	const ranked = resolved
		.map((spec) => valueOf({ spec, candidates }))
		.filter((value) => value !== undefined)
	const bounded = layers.includes('personal')
		? boundChecksOf({
				values: ranked,
				bounds: policyLayer.bounds,
				keys,
				registry: CONFIG_KEYS,
				policyFile: policyLayer.policy?.file ?? '',
			})
		: { checks: [], dropped: new Set<string>() }
	const personal = new Set(
		resolved.filter((spec) => spec.layer === 'personal').map((spec) => spec.key),
	)
	const values = ranked.filter(
		(value) => !bounded.dropped.has(value.key) && !(policyLayer.failed && personal.has(value.key)),
	)
	const checks = [
		...registryFindings.map((finding) => ({ finding, refused: true })),
		...reads.flatMap((read) => read.checks),
		...policyLayer.read.checks,
		...flagRead.checks,
		...bounded.checks,
	]
	return {
		projectFile,
		personalFile,
		repo,
		policy: policyLayer.policy,
		values,
		refusals: checks.filter((check) => check.refused).map((check) => check.finding),
		findings: checks.map((check) => check.finding),
	}
}
