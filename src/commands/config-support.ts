/** Shared by the `config` verbs: the answers, the key lookup, and what hides a key that `get` finds not set. */
import { resultOf } from '../lib/command-result.ts'
import { isFileLevel } from '../lib/config/config-checks.ts'
import { CONFIG_KEYS } from '../lib/config/config-keys.constants.ts'
import { configRootOf } from '../lib/config/config-root-of.ts'
import { REPOSITORY_FINDING_FILE } from '../lib/config/config.constants.ts'
import {
	FORBIDDEN_WORDS_CONFIG_KEY,
	FORBIDDEN_WORDS_FILE_NAME,
	OLD_HOME_KEY_PREFIX,
} from '../lib/config/find-old-homes.constants.ts'
import { findOldHomes } from '../lib/config/find-old-homes.ts'
import { repositorySettingsFilesOf } from '../lib/config/repository-settings-files.ts'
import { resolveConfigWithFiles } from '../lib/config/resolve-config.ts'
import { CONFIG_PATH_SEPARATOR } from '../lib/config/set-config-value.constants.ts'
import { sourcesOf } from '../lib/config/sources-of.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { jsonOf } from '../lib/print/print.ts'
import { CONFIG_UNKNOWN_KEY } from './config.constants.ts'

import type { CommandResult } from '../lib/command-result.types.ts'
import type {
	ConfigContext,
	ConfigKeySpec,
	RepositorySettingsFiles,
	ResolvedConfig,
} from '../lib/config/config.types.ts'
import type { ConfigJsonFinding, RunConfigParams } from './config.types.ts'

/** The answer of `exitCode` printing `lines`. */
export function linesAnswer(params: { exitCode: number; lines: readonly string[] }): CommandResult {
	return resultOf(params)
}

/** The answer of `exitCode` printing `value` as JSON. */
export function jsonAnswer(params: { exitCode: number; value: unknown }): CommandResult {
	return { exitCode: params.exitCode, output: jsonOf(params.value, '\t') }
}

/** A one-line refusal of `set` (exit 2). */
export function refusalAnswer(line: string): CommandResult {
	return linesAnswer({ exitCode: 2, lines: [line] })
}

/** The context of the readers for a call. */
export function contextOf(params: RunConfigParams): ConfigContext {
	return {
		root: configRootOf({ cwd: params.cwd }),
		environment: params.environment,
		platform: params.platform,
		home: params.home,
	}
}

/** The registry entry of a key path's top-level key, if any. */
export function specOf(keyPath: string): ConfigKeySpec | undefined {
	const top = keyPath.split(CONFIG_PATH_SEPARATOR)[0]
	return CONFIG_KEYS.find((spec) => spec.key === top)
}

/** The unknown-key fault (exit 2). */
export function unknownKeyAnswer(keyPath: string): CommandResult {
	return refusalAnswer(fillMessage({ template: CONFIG_UNKNOWN_KEY, values: { key: keyPath } }))
}

/** The findings of the resolved files with their refused flag (file order). */
export function fileFindingsOf(resolved: ResolvedConfig): ConfigJsonFinding[] {
	return resolved.findings.map((finding) => ({
		...finding,
		refused: resolved.refusals.includes(finding),
	}))
}

/** The resolution and the files git located for it (asked once: `resolveConfig` did, else this does). */
export function resolvedOf(context: ConfigContext): {
	resolved: ResolvedConfig
	located: RepositorySettingsFiles
} {
	const { resolved, settingsFiles } = resolveConfigWithFiles(context)
	return { resolved, located: settingsFiles ?? repositorySettingsFilesOf({ root: context.root }) }
}

// dialecte-allow duplicate-read: names the keys of one old home for a key; the old-home readers read the files
/** The key of the old home a personal key moved from: its git key, or the forbidden-words file. */
function oldHomeKeysOf(spec: ConfigKeySpec): string[] {
	const gitKey = `${OLD_HOME_KEY_PREFIX}${spec.key}`
	return spec.key === FORBIDDEN_WORDS_CONFIG_KEY ? [gitKey, FORBIDDEN_WORDS_FILE_NAME] : [gitKey]
}

/**
 * The files whose whole-file refusal hides a key (D6): the file of each source that may set it (`.dialecterc`, the
 * policy file, `config.yml`, `.dialecterc.local`); for a personal or policy key also git locating the policy file (a
 * refused policy layer drops it) and, for a personal key, the policy file.
 */
function hidingFilesOf(params: {
	spec: ConfigKeySpec
	resolved: ResolvedConfig
	located: RepositorySettingsFiles
}): string[] {
	const { spec, resolved, located } = params
	const found = located.outcome === 'found' ? located : undefined
	const sources = sourcesOf(spec)
	const sourceFiles = [
		sources.includes('project') ? resolved.projectFile : undefined,
		sources.includes('personal') || sources.includes('repo') ? resolved.personalFile : undefined,
		sources.includes('policy') ? found?.policyFile : undefined,
		sources.includes('local') ? found?.localFile : undefined,
	]
	const policyFiles = spec.layer === 'project' ? [] : [found?.policyFile, REPOSITORY_FINDING_FILE]
	return [...sourceFiles, ...policyFiles].filter((file) => file !== undefined)
}

// dialecte-allow duplicate-read: collects the findings that hide a key; notSetAnswer only prints them
/**
 * What hides a key that `get` finds not set: its own findings and the whole-file refusals of the files that hide it
 * (file order), then for a personal key the refusal of the old home it moved from (its git key, the forbidden-words
 * file).
 */
export function notSetFindingsOf(params: {
	spec: ConfigKeySpec
	resolved: ResolvedConfig
	located: RepositorySettingsFiles
	context: ConfigContext
}): ConfigJsonFinding[] {
	const { spec, resolved, located } = params
	const hidingFiles = hidingFilesOf({ spec, resolved, located })
	const fileFindings = fileFindingsOf(resolved).filter(
		(finding) =>
			finding.key === spec.key ||
			(hidingFiles.includes(finding.file) && finding.refused && isFileLevel(finding)),
	)
	if (spec.layer !== 'personal') return fileFindings
	const oldHomeKeys = oldHomeKeysOf(spec)
	const oldHomes = findOldHomes({ context: params.context, layer: 'personal' })
	const oldHomeFindings = oldHomes.refusals
		.filter((finding) => finding.key !== undefined && oldHomeKeys.includes(finding.key))
		.map((finding) => ({ ...finding, refused: true }))
	return [...fileFindings, ...oldHomeFindings]
}
