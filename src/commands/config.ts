/** `dialecte config list|get|set|check`: the effective settings, their sources and the writes (33CF section 4). */
import { homedir } from 'node:os'

import { COMMAND_MAP } from '../lib/command-map/command-map.constants.ts'
import { CONFIG_KEYS } from '../lib/config/config-keys.constants.ts'
import { findOldHomes } from '../lib/config/find-old-homes.ts'
import { resolveConfig } from '../lib/config/resolve-config.ts'
import { CONFIG_PATH_SEPARATOR } from '../lib/config/set-config-value.constants.ts'
import { valueAtPath } from '../lib/config/value-at-path.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { printLines, printOut } from '../lib/print/print.ts'
import { readArguments } from '../lib/review-rounds/round-arguments.ts'
import { PRIVATE_WORD_MASK } from '../lib/rules/mask-private-words.constants.ts'
import { runSet } from './config-set.ts'
import {
	linesAnswer,
	jsonAnswer,
	contextOf,
	resolvedOf,
	specOf,
	unknownKeyAnswer,
	fileFindingsOf,
	notSetFindingsOf,
} from './config-support.ts'
import {
	CONFIG_CHECK_MARK,
	CONFIG_CHECK_OK,
	CONFIG_COLUMN_SEPARATOR,
	CONFIG_ENVIRONMENT_SOURCE,
	CONFIG_FILE_SOURCE,
	CONFIG_FINDING_LINE,
	CONFIG_FINDING_LINE_NO_KEY,
	CONFIG_FLAG_SOURCE,
	CONFIG_FLAGS,
	CONFIG_JSON_FLAG,
	CONFIG_JSON_SCHEMA_VERSION,
	CONFIG_NO_SETTINGS,
	CONFIG_NOT_SET,
	CONFIG_NOTE_LINE,
	CONFIG_NOTE_MARK,
	CONFIG_REPO_SOURCE,
	CONFIG_UNEXPECTED_FAILURE,
	CONFIG_UNKNOWN_FAILURE_KIND,
	CONFIG_VERB_WORDS,
} from './config.constants.ts'

import type { ConfigListValue } from '../factory/json-schema/generated/config-list.schema.generated.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type {
	ConfigFinding,
	ConfigPathValue,
	ConfigSource,
	ConfigValue,
} from '../lib/config/config.types.ts'
import type { RoundArguments } from '../lib/review-rounds/review-rounds.types.ts'
import type {
	ConfigCall,
	ConfigJsonFinding,
	ConfigReport,
	ConfigVerb,
	RunConfigParams,
} from './config.types.ts'

/** The usage fault (exit 2). */
function usageAnswer(): CommandResult {
	return linesAnswer({ exitCode: 2, lines: COMMAND_MAP.config.usage })
}

/** True for a word naming a verb of `config`. */
function isVerb(word: string | undefined): word is ConfigVerb {
	return word !== undefined && Object.hasOwn(CONFIG_VERB_WORDS, word)
}

/** True when the words fit the verb: its word count (the flags `config` reads are `--json` only, never on `set`). */
function fitsVerb(params: { verb: ConfigVerb; read: RoundArguments }): boolean {
	const { verb, read } = params
	if (read.words.length !== CONFIG_VERB_WORDS[verb]) return false
	return verb !== 'set' || !read.flags.has(CONFIG_JSON_FLAG)
}

/** A source as a value line prints it. */
function sourceText(source: ConfigSource): string {
	if (source.kind === 'environment')
		return fillMessage({
			template: CONFIG_ENVIRONMENT_SOURCE,
			values: { variable: source.variable },
		})
	if (source.kind === 'flag')
		return fillMessage({ template: CONFIG_FLAG_SOURCE, values: { flag: source.flag } })
	const values = { file: source.file, line: String(source.line) }
	if (source.kind === 'repo')
		return fillMessage({ template: CONFIG_REPO_SOURCE, values: { ...values, repo: source.repo } })
	return fillMessage({ template: CONFIG_FILE_SOURCE, values })
}

/** One value line: the key, the value as compact JSON, the source. */
function valueLine(params: { key: string; value: unknown; source: ConfigSource }): string {
	return [params.key, JSON.stringify(params.value), sourceText(params.source)].join(
		CONFIG_COLUMN_SEPARATOR,
	)
}

/** True when the registry marks the key's list private: `list` names its source, never its words. */
function isPrivateKey(key: string): boolean {
	return CONFIG_KEYS.some((spec) => spec.key === key && 'private' in spec && spec.private === true)
}

/** One line of `list`: a private list shows the mask in place of its words. */
function listLine(value: ConfigValue): string {
	if (!isPrivateKey(value.key)) return valueLine(value)
	return [value.key, PRIVATE_WORD_MASK, sourceText(value.source)].join(CONFIG_COLUMN_SEPARATOR)
}

/** One entry of `list --json`: a private list has no value, `hidden` says why. */
function listEntry(value: ConfigValue): ConfigListValue {
	return isPrivateKey(value.key) ? { ...value, value: null, hidden: true } : value
}

/** One finding line: file:line first, then the key, then the problem. */
function findingLine(params: { mark: string; finding: ConfigFinding }): string {
	const { finding } = params
	const values = {
		mark: params.mark,
		file: finding.file,
		line: String(finding.line),
		key: finding.key ?? '',
		problem: finding.problem,
	}
	const template = finding.key === undefined ? CONFIG_FINDING_LINE_NO_KEY : CONFIG_FINDING_LINE
	return fillMessage({ template, values })
}

/** One note line. */
function noteLine(note: string): string {
	return fillMessage({ template: CONFIG_NOTE_LINE, values: { mark: CONFIG_NOTE_MARK, note } })
}

/** Both files resolved and the old homes of both layers: every finding (refused flag), then the notes. */
function reportOf(params: RunConfigParams): ConfigReport {
	const context = contextOf(params)
	const resolved = resolveConfig(context)
	const project = findOldHomes({ context, layer: 'project' })
	const personal = findOldHomes({ context, layer: 'personal' })
	const oldHomeRefusals = [...project.refusals, ...personal.refusals].map((finding) => ({
		...finding,
		refused: true,
	}))
	return {
		resolved,
		findings: [...fileFindingsOf(resolved), ...oldHomeRefusals],
		notes: [...project.notes, ...personal.notes],
	}
}

/** `config list`: one line per value, then each finding and note as a `!` line; exit 0 whatever it finds. */
function runList(call: ConfigCall): CommandResult {
	const { resolved, findings, notes } = reportOf(call.params)
	if (call.read.flags.has(CONFIG_JSON_FLAG)) {
		const { projectFile, personalFile, repo, values } = resolved
		const value = { schema: CONFIG_JSON_SCHEMA_VERSION, projectFile, personalFile, repo }
		const entries = values.map(listEntry)
		return jsonAnswer({ exitCode: 0, value: { ...value, values: entries, findings, notes } })
	}
	const noSettings = fillMessage({
		template: CONFIG_NO_SETTINGS,
		values: { projectFile: resolved.projectFile, personalFile: resolved.personalFile },
	})
	const empty = resolved.values.length === 0 && findings.length === 0
	const lines = [
		...(empty ? [noSettings] : resolved.values.map(listLine)),
		...findings.map((finding) => findingLine({ mark: CONFIG_NOTE_MARK, finding })),
		...notes.map(noteLine),
	]
	return linesAnswer({ exitCode: 0, lines })
}

/** `config check`: each finding as a `✗` line (exit 1), or the ok line (exit 0); then the notes. */
function runCheck(call: ConfigCall): CommandResult {
	const { resolved, findings, notes } = reportOf(call.params)
	const ok = findings.length === 0
	const exitCode = ok ? 0 : 1
	if (call.read.flags.has(CONFIG_JSON_FLAG))
		return jsonAnswer({
			exitCode,
			value: { schema: CONFIG_JSON_SCHEMA_VERSION, ok, findings, notes },
		})
	const okLine = fillMessage({
		template: CONFIG_CHECK_OK,
		values: { projectFile: resolved.projectFile, personalFile: resolved.personalFile },
	})
	const findingLines = findings.map((finding) => findingLine({ mark: CONFIG_CHECK_MARK, finding }))
	return linesAnswer({
		exitCode,
		lines: [...(ok ? [okLine] : findingLines), ...notes.map(noteLine)],
	})
}

/** `get` of a key with no value: `not set` then the key's findings (D21), or its JSON with them (D24); exit 1. */
function notSetAnswer(params: {
	keyPath: string
	findings: ConfigJsonFinding[]
	json: boolean
}): CommandResult {
	const { keyPath, findings } = params
	if (params.json) {
		const value = { schema: CONFIG_JSON_SCHEMA_VERSION, key: keyPath, value: null, source: null }
		return jsonAnswer({ exitCode: 1, value: { ...value, findings } })
	}
	const notSet = fillMessage({ template: CONFIG_NOT_SET, values: { key: keyPath } })
	const lines = findings.map((finding) => findingLine({ mark: CONFIG_NOTE_MARK, finding }))
	return linesAnswer({ exitCode: 1, lines: [notSet, ...lines] })
}

/** `config get <key[.path]>`: the value and the source of its top-level key. */
function runGet(call: ConfigCall): CommandResult {
	const keyPath = call.words[0]
	const spec = specOf(keyPath)
	if (spec === undefined) return unknownKeyAnswer(keyPath)
	const json = call.read.flags.has(CONFIG_JSON_FLAG)
	const context = contextOf(call.params)
	const { resolved, located } = resolvedOf(context)
	const top = resolved.values.find((value) => value.key === spec.key)
	const path = keyPath.split(CONFIG_PATH_SEPARATOR).slice(1)
	const found: ConfigPathValue =
		top === undefined ? { found: false } : valueAtPath({ value: top.value, path })
	if (top === undefined || !found.found) {
		const findings = notSetFindingsOf({ spec, resolved, located, context })
		return notSetAnswer({ keyPath, findings, json })
	}
	const { source } = top
	if (json)
		return jsonAnswer({
			exitCode: 0,
			value: { schema: CONFIG_JSON_SCHEMA_VERSION, key: keyPath, value: found.value, source },
		})
	return linesAnswer({
		exitCode: 0,
		lines: [valueLine({ key: keyPath, value: found.value, source })],
	})
}

/** The verbs of `config`. */
const RUN_VERB: Readonly<Record<ConfigVerb, (call: ConfigCall) => CommandResult>> = {
	list: runList,
	get: runGet,
	set: runSet,
	check: runCheck,
}

/** `config` on its words: the answer, never printed here (the tests call it with their own machine). */
export function runConfig(params: RunConfigParams): CommandResult {
	const read = readArguments({ argv: params.argv, valueOptions: [], flags: CONFIG_FLAGS })
	if (typeof read === 'string') return usageAnswer()
	const verb = read.words[0]
	if (!isVerb(verb) || !fitsVerb({ verb, read })) return usageAnswer()
	return RUN_VERB[verb]({ params, read, words: read.words.slice(1) })
}

/** The line `run` prints when `runConfig` throws: the kind of the failure, never its message. */
export function failureLineOf(error: unknown): string {
	const name =
		typeof error === 'object' && error !== null ? (error as { name?: unknown }).name : undefined
	const kind = typeof name === 'string' && name !== '' ? name : CONFIG_UNKNOWN_FAILURE_KIND
	return fillMessage({ template: CONFIG_UNEXPECTED_FAILURE, values: { kind } })
}

/** The entry of `dialecte config`: prints the answer and exits with its code. */
export async function run(argv: string[]): Promise<void> {
	try {
		const result = runConfig({
			cwd: process.cwd(),
			argv,
			environment: process.env,
			platform: process.platform,
			home: homedir(),
		})
		printOut({ stream: 'stdout', text: result.output })
		if (result.exitCode !== 0) process.exit(result.exitCode)
	} catch (error) {
		printLines({ stream: 'stderr', lines: [failureLineOf(error)] })
		process.exit(1)
	}
}
