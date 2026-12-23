/** The checks of `config set` (numbered as the design's section 1.3): each answers the refusal line or undefined. */
import { lstatSync } from 'node:fs'

import { isFileLevel, stringsOf } from '../lib/config/config-checks.ts'
import { CONFIG_KEYS } from '../lib/config/config-keys.constants.ts'
import {
	LOCAL_FILE_IGNORE_LINE,
	LOCAL_FILE_STATE_PROBLEMS,
	LOCAL_FILE_WRITER_SUFFIX,
	REPOSITORY_FINDING_FILE,
} from '../lib/config/config.constants.ts'
import { FORBIDDEN_WORDS_CONFIG_KEY } from '../lib/config/find-old-homes.constants.ts'
import { localFileStateOf } from '../lib/config/local-file-state.ts'
import { boundChecksOf } from '../lib/config/policy-bounds.ts'
import { readConfigFile } from '../lib/config/read-config-file.ts'
import { readPolicyFile } from '../lib/config/read-policy-file.ts'
import { sourcesOf } from '../lib/config/sources-of.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { findReferences } from '../lib/rules/committed-text.ts'
import { forbiddenWordPatterns, readForbiddenWords } from '../lib/rules/forbidden-words.ts'
import { specOf, notSetFindingsOf } from './config-support.ts'
import {
	CONFIG_SET_BAD_VALUE,
	CONFIG_POLICY_FILE_ANYWHERE,
	CONFIG_POLICY_FILE_AT,
	CONFIG_SET_GIT_UNREADABLE,
	CONFIG_SET_LIST_LINE,
	CONFIG_SET_LIST_UNREADABLE,
	CONFIG_SET_LOCAL_FILE_REFUSED,
	CONFIG_SET_LOCAL_IS_FOLDER,
	CONFIG_SET_LOCAL_IS_LINK,
	CONFIG_SET_NO_LOCAL_FILE,
	CONFIG_SET_NO_REPOSITORY,
	CONFIG_SET_NOT_LOCAL,
	CONFIG_SET_PERSONAL_HOME,
	CONFIG_SET_PERSONAL_TOP_HOME,
	CONFIG_SET_POLICY_HOME,
	CONFIG_SET_POLICY_REFUSED,
	CONFIG_SET_PROJECT_HOME,
	CONFIG_SET_UNUSABLE_FILE,
} from './config.constants.ts'

import type {
	ConfigContext,
	ConfigFinding,
	ConfigKeySpec,
	RepositorySettingsFiles,
	ResolvedConfig,
} from '../lib/config/config.types.ts'
import type { ForbiddenWordsListError } from '../lib/rules/forbidden-words.ts'
import type { ConfigWrite } from './config.types.ts'

/** The policy file as a line names it: with its place when git located one, else by its name. */
function policyFileNameOf(located: RepositorySettingsFiles): string {
	return located.outcome === 'found'
		? fillMessage({ template: CONFIG_POLICY_FILE_AT, values: { file: located.policyFile } })
		: CONFIG_POLICY_FILE_ANYWHERE
}

/** Where a key that `.dialecterc.local` does not keep lives (check 3). */
function homeOf(params: {
	spec: ConfigKeySpec
	resolved: ResolvedConfig
	located: RepositorySettingsFiles
}): string {
	const { spec, resolved } = params
	if (spec.layer === 'project')
		return fillMessage({
			template: CONFIG_SET_PROJECT_HOME,
			values: { projectFile: resolved.projectFile },
		})
	if (spec.layer === 'policy')
		return fillMessage({
			template: CONFIG_SET_POLICY_HOME,
			values: { policyFile: policyFileNameOf(params.located) },
		})
	const template = sourcesOf(spec).includes('repo')
		? CONFIG_SET_PERSONAL_HOME
		: CONFIG_SET_PERSONAL_TOP_HOME
	return fillMessage({ template, values: { personalFile: resolved.personalFile } })
}

/** Check 3: the refusal of a key `.dialecterc.local` does not keep, undefined when it keeps it. */
export function notLocalRefusal(params: {
	spec: ConfigKeySpec
	resolved: ResolvedConfig
	located: RepositorySettingsFiles
}): string | undefined {
	if (sourcesOf(params.spec).includes('local')) return undefined
	return fillMessage({
		template: CONFIG_SET_NOT_LOCAL,
		values: { key: params.spec.key, home: homeOf(params) },
	})
}

/** Check 4: the local file git locates at a checkout top, or the refusal when git locates none. */
export function localFileOf(
	located: RepositorySettingsFiles,
): { file: string } | { refusal: string } {
	if (located.outcome === 'none') return { refusal: CONFIG_SET_NO_REPOSITORY }
	if (located.outcome === 'unreadable')
		return {
			refusal: fillMessage({
				template: CONFIG_SET_GIT_UNREADABLE,
				values: { reason: located.reason },
			}),
		}
	if (located.localFile === undefined) return { refusal: CONFIG_SET_NO_LOCAL_FILE }
	return { file: located.localFile }
}

/** The refusal of a target file `set` cannot edit: where, and the reader's problem. */
export function unusableFileRefusal(finding: ConfigFinding): string {
	const values = { file: finding.file, line: String(finding.line), problem: finding.problem }
	return fillMessage({ template: CONFIG_SET_UNUSABLE_FILE, values })
}

/**
 * The local file's current value of `key` (its top level), or the refusal of a file `set` cannot edit (not YAML,
 * not a mapping, `schema` missing or not 1; check 7, D22).
 */
export function currentValueOf(params: {
	file: string
	key: string
}): { value: unknown } | { refusal: string } {
	const read = readConfigFile({ file: params.file, layer: 'local' })
	if (read.missing) return { value: undefined }
	const unusable = read.findings[0]
	if (unusable !== undefined) return { refusal: unusableFileRefusal(unusable) }
	return { value: read.entries.find((entry) => entry.key === params.key)?.value }
}

/** The refusal naming where the forbidden words cannot be read (never a word). */
function listUnreadableRefusal(params: { file: string; line: number; problem: string }): string {
	const values = { file: params.file, line: String(params.line), problem: params.problem }
	return fillMessage({ template: CONFIG_SET_LIST_UNREADABLE, values })
}

/** Check 9 (a): the refused finding that hides the config.yml `forbiddenWords` list, undefined when it has a value or none hides it. */
function hiddenListRefusal(params: {
	resolved: ResolvedConfig
	located: RepositorySettingsFiles
	context: ConfigContext
}): string | undefined {
	const { resolved, located, context } = params
	if (resolved.values.some((value) => value.key === FORBIDDEN_WORDS_CONFIG_KEY)) return undefined
	const spec = specOf(FORBIDDEN_WORDS_CONFIG_KEY)
	if (spec === undefined)
		throw new Error(`the registry holds no ${FORBIDDEN_WORDS_CONFIG_KEY} entry`)
	const hiding = notSetFindingsOf({ spec, resolved, located, context }).find(
		(finding) => finding.refused,
	)
	return hiding === undefined ? undefined : listUnreadableRefusal(hiding)
}

/**
 * Checks 9 and 10's words: those of the effective config.yml `forbiddenWords` and of the single reader, or the
 * refusal of a list that cannot be read (config.yml's first, then the reader's user file).
 */
export function checkedWordsOf(params: {
	resolved: ResolvedConfig
	located: RepositorySettingsFiles
	context: ConfigContext
}): { words: string[] } | { refusal: string } {
	const { resolved, context } = params
	const hidden = hiddenListRefusal(params)
	if (hidden !== undefined) return { refusal: hidden }
	const unreadable: ForbiddenWordsListError[] = []
	const read = readForbiddenWords({
		root: context.root,
		environment: context.environment,
		onUnreadable: (error) => unreadable.push(error),
	})
	if (unreadable[0] !== undefined) {
		const { file, message } = unreadable[0]
		return {
			refusal: listUnreadableRefusal({ file, line: CONFIG_SET_LIST_LINE, problem: message }),
		}
	}
	const listed = resolved.values.find((value) => value.key === FORBIDDEN_WORDS_CONFIG_KEY)
	const configured = Array.isArray(listed?.value)
		? listed.value.filter((word): word is string => typeof word === 'string')
		: []
	return { words: [...read, ...configured] }
}

// dialecte-allow duplicate-read: judges one value text against an explicit word list (config.yml words included); forbiddenWordRefusal reads the machine list for lot verb options
/** True when the raw value text or a decoded string of the value holds one of `words` (check 10). */
export function holdsForbiddenWord(params: {
	words: readonly string[]
	text: string
	value: unknown
}): boolean {
	const patterns = forbiddenWordPatterns(params.words)
	return [params.text, ...stringsOf(params.value)].some(
		(text) => findReferences({ text, patterns }).length > 0,
	)
}

/** The refusal of a value by `problem`, the line of checks 11 and 12. */
function valueProblemLine(params: { keyPath: string; problem: string }): string {
	const values = { key: params.keyPath, problem: params.problem }
	return fillMessage({ template: CONFIG_SET_BAD_VALUE, values })
}

/** Check 11: the key's check on the top-level value the write makes (D22: only its own); undefined when it holds. */
export function valueRefusal(params: {
	write: ConfigWrite
	spec: ConfigKeySpec
	topValue: unknown
}): string | undefined {
	const problem = params.spec.problemOf(params.topValue)
	if (problem === undefined) return undefined
	return valueProblemLine({ keyPath: params.write.keyPath, problem })
}

/**
 * Check 12: the policy bound on the value the write makes, judged as the effective one (nothing ranks above
 * `local`); the first refused finding of the bounds of its key, undefined when it holds or no policy file bounds it.
 */
export function boundRefusal(params: {
	write: ConfigWrite
	spec: ConfigKeySpec
	topValue: unknown
	located: RepositorySettingsFiles
}): string | undefined {
	const { write, spec, located } = params
	if (located.outcome !== 'found') return undefined
	const policy = readPolicyFile({ file: located.policyFile })
	if (policy.missing) return undefined
	const source = { kind: 'local', file: write.file, line: 0 } as const
	const { checks } = boundChecksOf({
		values: [{ key: spec.key, value: params.topValue, source }],
		bounds: policy.bounds,
		keys: [spec],
		registry: CONFIG_KEYS,
		policyFile: policy.file,
	})
	const refused = checks.find((check) => check.refused)
	if (refused === undefined) return undefined
	return valueProblemLine({ keyPath: write.keyPath, problem: refused.finding.problem })
}

/** The refusal of the local file: `config set: {file} is {problem}; nothing written`. */
function localFileRefusal(params: { file: string; problem: string }): string {
	return `${fillMessage({ template: CONFIG_SET_LOCAL_FILE_REFUSED, values: params })}${LOCAL_FILE_WRITER_SUFFIX}`
}

// dialecte-allow duplicate-read: the lstat kind of the one local settings file; unrelated to the station start kinds
/** Check 5: the refusal of a local file that is a link (a dangling one too) or a folder, undefined otherwise. */
export function localFileKindRefusal(file: string): string | undefined {
	let stat
	try {
		stat = lstatSync(file)
	} catch {
		return undefined
	}
	if (stat.isSymbolicLink()) return localFileRefusal({ file, problem: CONFIG_SET_LOCAL_IS_LINK })
	if (stat.isDirectory()) return localFileRefusal({ file, problem: CONFIG_SET_LOCAL_IS_FOLDER })
	return undefined
}

/** Check 6: the refusal of a local file git tracks, exposes or cannot judge, undefined when it is ignored. */
export function localFileStateRefusal(file: string): string | undefined {
	const judged = localFileStateOf({ localFile: file })
	if (judged.state === 'ignored') return undefined
	const problem = fillMessage({
		template: LOCAL_FILE_STATE_PROBLEMS[judged.state],
		values: {
			line: LOCAL_FILE_IGNORE_LINE,
			reason: judged.state === 'unreadable' ? judged.reason : '',
		},
	})
	return localFileRefusal({ file, problem })
}

/** Check 8: the refusal of the policy file, or of git locating it, as a whole (not of one key), undefined when none. */
export function policyFileRefusal(params: {
	resolved: ResolvedConfig
	located: RepositorySettingsFiles
}): string | undefined {
	const policyFile = params.located.outcome === 'found' ? params.located.policyFile : undefined
	const finding = params.resolved.refusals.find(
		(refusal) =>
			(refusal.file === policyFile || refusal.file === REPOSITORY_FINDING_FILE) &&
			isFileLevel(refusal),
	)
	if (finding === undefined) return undefined
	const values = { file: finding.file, line: String(finding.line), problem: finding.problem }
	return fillMessage({ template: CONFIG_SET_POLICY_REFUSED, values })
}
