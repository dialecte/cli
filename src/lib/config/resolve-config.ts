import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { checkConfigEntry } from './check-config-entry.ts'
import { composeRegistry } from './compose-registry.ts'
import { CONFIG_KEYS } from './config-keys.constants.ts'
import {
	CONFIG_FILE_KINDS,
	CONFIG_FILE_LAYERS,
	CONFIG_LAYERS,
	CONFIG_REPOS_KEY,
	CONFIG_SOURCE_RANKS,
	DUPLICATE_REPOS_ENTRY_PROBLEM,
	LOCAL_FILE_IGNORE_LINE,
	LOCAL_FILE_READER_SUFFIX,
	LOCAL_FILE_STATE_PROBLEMS,
	PROJECT_CONFIG_FILE_NAME,
	REPOSITORY_FINDING_FILE,
	REPOSITORY_UNREADABLE_PROBLEM,
} from './config.constants.ts'
import { localFileStateOf } from './local-file-state.ts'
import { personalConfigFileOf } from './personal-config-file-of.ts'
import { boundChecksOf } from './policy-bounds.ts'
import { readConfigFile } from './read-config-file.ts'
import { readPolicyFile } from './read-policy-file.ts'
import { registryProblemsOf } from './registry-problems.ts'
import { normalizeRepoKey, repoKeyOf } from './repo-key-of.ts'
import { repositorySettingsFilesOf } from './repository-settings-files.ts'
import { flagsOf, knownKeysOf } from './resolve-config-flags.ts'
import { sourcesOf } from './sources-of.ts'

import type {
	ConfigContext,
	ConfigEntry,
	ConfigFinding,
	ConfigKeySpec,
	ConfigClass,
	ConfigFileKind,
	ConfigRepoEntry,
	ConfigSource,
	ConfigSourceKind,
	ConfigValue,
	ConfigLayer,
	RepositorySettingsFiles,
	ResolvedConfig,
} from './config.types.ts'
import type {
	ConfigCheck,
	ComposedRegistry,
	ConfigLayerRead,
	PolicyLayerRead,
	RankedValues,
	ResolvedConfigWithFiles,
} from './resolve-config.types.ts'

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
			problem: DUPLICATE_REPOS_ENTRY_PROBLEM,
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
 * What the local file brings: nothing when it is absent (no git call); when present, what `readLayer` reads if git
 * ignores it, else one refused file-level finding and no value, the file never opened (what git cannot vouch for
 * could be committed, so none of its text is read, parsed or printed).
 */
function readLocalLayer(params: Parameters<typeof readLayer>[0]): ConfigLayerRead {
	const { file } = params
	if (!existsSync(file)) return { checks: [], candidates: [] }
	const judged = localFileStateOf({ localFile: file })
	if (judged.state === 'ignored') return readLayer(params)
	const problem = `${fillMessage({
		template: LOCAL_FILE_STATE_PROBLEMS[judged.state],
		values: {
			line: LOCAL_FILE_IGNORE_LINE,
			reason: judged.state === 'unreadable' ? judged.reason : '',
		},
	})}${LOCAL_FILE_READER_SUFFIX}`
	return { checks: [{ finding: { file, line: 0, problem }, refused: true }], candidates: [] }
}

/**
 * What the policy file brings: its file-level findings (refused, no value, `failed`), else its bounds and, when the
 * `policy` layer resolves, its settings judged as policy entries; an entry of a registry key the narrowed `keys`
 * leave out is not judged.
 */
function readPolicyLayer(params: {
	located: RepositorySettingsFiles | undefined
	keys: readonly ConfigKeySpec[]
	known: readonly ConfigKeySpec[]
	judgeSettings: boolean
}): PolicyLayerRead {
	const empty = { read: { checks: [], candidates: [] }, bounds: [], failed: false }
	const { located } = params
	if (located?.outcome === 'unreadable') return unreadablePolicyLayer({ reason: located.reason })
	if (located?.outcome !== 'found') return empty
	const read = readPolicyFile({ file: located.policyFile })
	if (read.missing) return empty
	if (read.findings.length > 0 || read.digest === undefined)
		return failedPolicyLayer({ findings: read.findings })
	const { file } = read
	const judged = read.settings.filter(
		(entry) =>
			params.judgeSettings &&
			(params.keys.some((spec) => spec.key === entry.key) ||
				!params.known.some((spec) => spec.key === entry.key)),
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

/** The policy layer of a policy file that cannot be used: every finding refused, no value, `failed`. */
function failedPolicyLayer(params: { findings: readonly ConfigFinding[] }): PolicyLayerRead {
	return {
		read: {
			checks: params.findings.map((finding) => ({ finding, refused: true })),
			candidates: [],
		},
		bounds: [],
		failed: true,
	}
}

/** The policy layer when git cannot locate the policy file: no policy, one refusal, every personal value dropped. */
function unreadablePolicyLayer(params: { reason: string }): PolicyLayerRead {
	const problem = fillMessage({
		template: REPOSITORY_UNREADABLE_PROBLEM,
		values: { reason: params.reason },
	})
	return failedPolicyLayer({ findings: [{ file: REPOSITORY_FINDING_FILE, line: 0, problem }] })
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
		const variable = sourcesOf(spec).includes('environment') ? spec.environment : undefined
		const text = variable === undefined ? undefined : params.environment[variable]
		return variable === undefined || text === undefined || text === ''
			? []
			: [
					{
						key: spec.key,
						value: text,
						source: { kind: 'environment', variable },
					},
				]
	})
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
	return resolveConfigWithFiles(context).resolved
}

/**
 * `resolveConfig` and the files git located for it (undefined when neither the policy nor the personal layer was
 * resolved), so a caller naming those files asks git once.
 */
export function resolveConfigWithFiles(context: ConfigContext): ResolvedConfigWithFiles {
	const registry = registryOf(context)
	const keys = registry.keys
	const layers = context.layers ?? CONFIG_LAYERS
	const projectFile = join(context.root, PROJECT_CONFIG_FILE_NAME)
	const personalFile = personalConfigFileOf(context)
	const repoKey = layers.includes('personal')
		? repoKeyOf({ root: context.root, platform: context.platform })
		: undefined
	const known = knownKeysOf(context)
	const located =
		layers.includes('policy') || layers.includes('personal')
			? repositorySettingsFilesOf({ root: context.root })
			: undefined
	const reads = fileLayerReadsOf({
		context,
		keys,
		repoKey: repoKey?.key,
		located,
		projectFile,
		personalFile,
	})
	const policyLayer = readPolicyLayer({
		located,
		keys,
		known,
		judgeSettings: layers.includes('policy'),
	})
	const flagRead = flagsOf({
		flags: context.flags ?? [],
		keys,
		known,
		personalRead: layers.includes('personal'),
	})
	const ranked = rankedValuesOf({ context, keys, layers, reads, policyLayer, flagRead })
	const bounded = boundedValuesOf({ layers, ranked, keys, known, policyLayer })
	const checks = [
		...registry.findings.map((finding) => ({ finding, refused: true })),
		...reads.flatMap((read) => read.checks),
		...policyLayer.read.checks,
		...flagRead.checks,
		...bounded.checks,
	]
	const result: ResolvedConfig = {
		projectFile,
		personalFile,
		repo: repoKey && { key: repoKey.key, from: repoKey.from },
		policy: policyLayer.policy,
		values: bounded.values,
		refusals: checks.filter((check) => check.refused).map((check) => check.finding),
		findings: checks.map((check) => check.finding),
	}
	return { resolved: result, settingsFiles: located }
}

/** The registry a resolution runs on: the composed keys without the broken ones, and the findings of the registry itself. */
function registryOf(context: ConfigContext): ComposedRegistry {
	const composed = composeRegistry({
		base: context.keys ?? CONFIG_KEYS,
		packs: context.packs ?? [],
	})
	const baseFindings = registryProblemsOf({ keys: composed.keys })
	const broken = new Set(baseFindings.map((finding) => finding.key))
	return {
		keys: composed.keys.filter((spec) => !broken.has(spec.key)),
		findings: [...baseFindings, ...composed.conflicts],
	}
}

/** The reads of the project, personal and local files of the layers resolved, in file order. */
function fileLayerReadsOf(params: {
	context: ConfigContext
	keys: readonly ConfigKeySpec[]
	repoKey: string | undefined
	located: RepositorySettingsFiles | undefined
	projectFile: string
	personalFile: string
}): ConfigLayerRead[] {
	const { context } = params
	const layers = context.layers ?? CONFIG_LAYERS
	const settingsFiles: { policyFile?: string; localFile?: string } =
		params.located?.outcome === 'found' ? params.located : {}
	const layerOf = { keys: params.keys, repoKey: params.repoKey, platform: context.platform }
	return fileOfKindOf({
		project: params.projectFile,
		personal: params.personalFile,
		local: layers.includes('personal') ? settingsFiles.localFile : undefined,
	})
		.filter((entry) => layers.includes(CONFIG_FILE_LAYERS[entry.kind]))
		.map((entry) => (entry.kind === 'local' ? readLocalLayer : readLayer)({ ...layerOf, ...entry }))
}

/** The value of every key of the layers resolved (D5), from every layer's candidates, and the personal keys among them. */
function rankedValuesOf(params: {
	context: ConfigContext
	keys: readonly ConfigKeySpec[]
	layers: readonly ConfigClass[]
	reads: readonly ConfigLayerRead[]
	policyLayer: PolicyLayerRead
	flagRead: ConfigLayerRead
}): RankedValues {
	const resolved = params.keys.filter((spec) => params.layers.includes(spec.layer))
	const candidates = [
		...params.reads.flatMap((read) => read.candidates),
		...params.policyLayer.read.candidates,
		...params.flagRead.candidates,
		...environmentCandidatesOf({ keys: resolved, environment: params.context.environment }),
	]
	return {
		values: resolved
			.map((spec) => valueOf({ spec, candidates }))
			.filter((value) => value !== undefined),
		personal: new Set(resolved.filter((spec) => spec.layer === 'personal').map((spec) => spec.key)),
	}
}

/** The ranked values the policy bounds leave (a failed policy file also drops the personal ones), and the checks of the bounds. */
function boundedValuesOf(params: {
	layers: readonly ConfigClass[]
	ranked: RankedValues
	keys: readonly ConfigKeySpec[]
	known: ConfigKeySpec[]
	policyLayer: PolicyLayerRead
}): { values: ConfigValue[]; checks: ConfigCheck[] } {
	const { ranked, policyLayer } = params
	const bounded = params.layers.includes('personal')
		? boundChecksOf({
				values: ranked.values,
				bounds: policyLayer.bounds,
				keys: params.keys,
				registry: params.known,
				policyFile: policyLayer.policy?.file ?? '',
			})
		: { checks: [], dropped: new Set<string>() }
	return {
		values: ranked.values.filter(
			(value) =>
				!bounded.dropped.has(value.key) && !(policyLayer.failed && ranked.personal.has(value.key)),
		),
		checks: bounded.checks,
	}
}
