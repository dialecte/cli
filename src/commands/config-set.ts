/** `config set <key[.path]> <value>`: the checks, then one write (33CF section 4). */
import { isMapping } from '../lib/config/config-checks.ts'
import { CONFIG_PATH_SEPARATOR } from '../lib/config/set-config-value.constants.ts'
import { setConfigValue } from '../lib/config/set-config-value.ts'
import { errorCodeOf } from '../lib/file-system.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import {
	notLocalRefusal,
	localFileOf,
	unusableFileRefusal,
	currentValueOf,
	checkedWordsOf,
	holdsForbiddenWord,
	valueRefusal,
	boundRefusal,
	localFileKindRefusal,
	localFileStateRefusal,
	policyFileRefusal,
} from './config-set-checks.ts'
import {
	linesAnswer,
	refusalAnswer,
	contextOf,
	specOf,
	unknownKeyAnswer,
	resolvedOf,
} from './config-support.ts'
import {
	CONFIG_SET_CANNOT_WRITE,
	CONFIG_SET_FORBIDDEN_WORD,
	CONFIG_SET_WRITTEN,
} from './config.constants.ts'

import type { CommandResult } from '../lib/command-result.types.ts'
import type { ConfigCall, ConfigWrite } from './config.types.ts'

/** The value text as `set` writes it: its JSON value when it is JSON, else the text itself (never read as YAML). */
function valueOf(text: string): unknown {
	try {
		return JSON.parse(text) as unknown
	} catch {
		return text
	}
}

/** `value` set at `path` inside `base`, a copy (a step that is not a mapping starts a new one). */
function withPathValue(params: {
	base: unknown
	path: readonly string[]
	value: unknown
}): unknown {
	const [key, ...rest] = params.path
	if (key === undefined) return params.value
	const base = isMapping(params.base) ? params.base : {}
	return { ...base, [key]: withPathValue({ base: base[key], path: rest, value: params.value }) }
}

/** The top-level value the write makes: `write.value` merged at its path into the file's current value. */
function topValueOf(params: { write: ConfigWrite; current: unknown }): unknown {
	const path = params.write.keyPath.split(CONFIG_PATH_SEPARATOR).slice(1)
	return withPathValue({ base: params.current, path, value: params.write.value })
}

/** `config set <key[.path]> <value>`: the checks (numbered as the design's section 1.3), then one write. */
export function runSet(call: ConfigCall): CommandResult {
	const [keyPath, text] = call.words
	const spec = specOf(keyPath)
	if (spec === undefined) return unknownKeyAnswer(keyPath)
	const context = contextOf(call.params)
	const { resolved, located } = resolvedOf(context)
	const notLocal = notLocalRefusal({ spec, resolved, located })
	if (notLocal !== undefined) return refusalAnswer(notLocal)
	const local = localFileOf(located)
	if ('refusal' in local) return refusalAnswer(local.refusal)
	const unusable = localFileKindRefusal(local.file) ?? localFileStateRefusal(local.file)
	if (unusable !== undefined) return refusalAnswer(unusable)
	const current = currentValueOf({ file: local.file, key: spec.key })
	if ('refusal' in current) return refusalAnswer(current.refusal)
	const policyRefusal = policyFileRefusal({ resolved, located })
	if (policyRefusal !== undefined) return refusalAnswer(policyRefusal)
	const value = valueOf(text)
	const listed = checkedWordsOf({ resolved, located, context })
	if ('refusal' in listed) return refusalAnswer(listed.refusal)
	if (holdsForbiddenWord({ words: listed.words, text, value }))
		return refusalAnswer(CONFIG_SET_FORBIDDEN_WORD)
	const write = { file: local.file, keyPath, value }
	const topValue = topValueOf({ write, current: current.value })
	const refusal =
		valueRefusal({ write, spec, topValue }) ?? boundRefusal({ write, spec, topValue, located })
	if (refusal !== undefined) return refusalAnswer(refusal)
	try {
		const outcome = setConfigValue({ file: write.file, layer: 'local', path: keyPath, value })
		if ('refused' in outcome) return refusalAnswer(unusableFileRefusal(outcome.refused))
	} catch (error) {
		const values = { file: write.file, code: errorCodeOf(error) }
		return refusalAnswer(fillMessage({ template: CONFIG_SET_CANNOT_WRITE, values }))
	}
	return linesAnswer({
		exitCode: 0,
		lines: [
			fillMessage({ template: CONFIG_SET_WRITTEN, values: { key: keyPath, file: write.file } }),
		],
	})
}
