import { createHash } from 'node:crypto'

import { isRecord } from '../is-record.ts'
import {
	JUDGEMENT_ACCESS,
	JUDGEMENT_KIND_KEYS,
	JUDGEMENT_TIERS,
	KIND_FILE_PATTERN,
	PLACEHOLDER_NAMES,
	PLACEHOLDER_PATTERN,
	RUN_SIDES,
	TEXT_PLACEHOLDER,
} from './judgement.constants.ts'

import { parse } from 'yaml'

import type { ModelTierName } from '../../lib/models/model-tiers.types.ts'
import type { JudgementKind, JudgementKindKey, RunSide } from './judgement.types.ts'

/** The kind `name` read from the bytes of its file, or one fault for each thing wrong with them. */
export function judgementKindOf(params: {
	name: string
	bytes: Buffer
}): JudgementKind | { faults: readonly string[] } {
	const { name, bytes } = params
	const parts = KIND_FILE_PATTERN.exec(bytes.toString('utf8').replaceAll('\r\n', '\n'))
	if (parts === null)
		return { faults: ['the file does not open with front matter between --- lines'] }
	const [, block, prompt] = parts
	const front = frontOf({ block })
	if (front === undefined) return { faults: ['the front matter is not a list of keys and values'] }

	const faults = [...keyFaultsOf({ front, name }), ...placeholderFaultsOf({ prompt })]
	if (faults.length > 0) return { faults }
	return {
		name,
		description: String(front.description),
		tier: front.tier as ModelTierName,
		side: front.side as RunSide,
		prompt,
		hash: createHash('sha256').update(bytes).digest('hex'),
	}
}

/** The front matter as keys and values, or undefined when it is none. The parser's message is not kept. */
function frontOf(params: { block: string }): Record<string, unknown> | undefined {
	try {
		const front: unknown = parse(params.block)
		return isRecord(front) ? front : undefined
	} catch {
		return undefined
	}
}

function keyFaultsOf(params: { front: Record<string, unknown>; name: string }): string[] {
	const { front, name } = params
	const known: readonly string[] = JUDGEMENT_KIND_KEYS
	const unknown = Object.keys(front)
		.filter((key) => !known.includes(key))
		.map((key) => `unknown key: ${key}`)
	const wrong = JUDGEMENT_KIND_KEYS.flatMap((key) => {
		if (!Object.hasOwn(front, key)) return [`missing key: ${key}`]
		const fault = valueFaultOf({ key, value: front[key], name })
		return fault === undefined ? [] : [fault]
	})
	return [...unknown, ...wrong]
}

function valueFaultOf(params: {
	key: JudgementKindKey
	value: unknown
	name: string
}): string | undefined {
	const { key, value, name } = params
	if (typeof value !== 'string' || value.trim() === '') return `${key}: it must be a text`
	switch (key) {
		case 'name':
			return value === name ? undefined : `name: ${value} is not the file's name, ${name}`
		case 'description':
			return value.trim().includes('\n') ? 'description: it must be one line' : undefined
		case 'tier':
			return Object.hasOwn(JUDGEMENT_TIERS, value)
				? undefined
				: `tier: ${value} is none of ${Object.keys(JUDGEMENT_TIERS).join(', ')}`
		case 'side':
			return Object.hasOwn(RUN_SIDES, value)
				? undefined
				: `side: ${value} is none of ${Object.keys(RUN_SIDES).join(', ')}`
		case 'access':
			return value === JUDGEMENT_ACCESS ? undefined : `access: ${value} is not ${JUDGEMENT_ACCESS}`
	}
}

function placeholderFaultsOf(params: { prompt: string }): string[] {
	const known: readonly string[] = PLACEHOLDER_NAMES
	const used = new Set([...params.prompt.matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1]))
	const unknown = [...used]
		.filter((word) => !known.includes(word))
		.map((word) => `unknown placeholder: {${word}}`)
	const missing = used.has(TEXT_PLACEHOLDER) ? [] : [`missing placeholder: {${TEXT_PLACEHOLDER}}`]
	return [...unknown, ...missing]
}
