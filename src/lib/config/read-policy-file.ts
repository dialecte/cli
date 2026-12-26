import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'

import { stableJson } from '../../factory/stable-json.ts'
import { errorReasonOf } from '../error-reason.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import {
	CONFIG_SCHEMA_KEY,
	POLICY_DUPLICATE_KEY_PROBLEM,
	POLICY_MEMBER_NOT_OBJECT_PROBLEM,
	POLICY_MEMBERS,
	POLICY_NOT_OBJECT_PROBLEM,
	POLICY_NOT_STRICT_JSON_PROBLEM,
	POLICY_SCHEMA_MISSING_PROBLEM,
	POLICY_SCHEMA_NOT_A_NUMBER_PROBLEM,
	POLICY_SCHEMA_UPGRADE_PROBLEM,
	POLICY_SCHEMA_VERSION,
	POLICY_UNKNOWN_MEMBER_PROBLEM,
} from './config.constants.ts'
import { lineAt } from './line-at.ts'

import { getNodeValue, parseTree, printParseErrorCode } from 'jsonc-parser'

import type {
	ConfigEntry,
	ConfigFinding,
	PolicyBoundEntry,
	PolicyFileRead,
} from './config.types.ts'
import type { Node, ParseError } from 'jsonc-parser'

/** The offset an error is reported at: a trailing comma is reported on the comma, not on the closer. */
function errorOffsetOf(params: { text: string; error: ParseError }): number {
	const before = params.text.slice(0, params.error.offset).trimEnd()
	return before.endsWith(',') ? before.length - 1 : params.error.offset
}

/** The named property nodes of an object node, as `[key, key node, value node]`. */
function membersOf(node: Node): { key: string; keyNode: Node; valueNode: Node }[] {
	return (node.children ?? []).flatMap((property) => {
		const [keyNode, valueNode] = property.children ?? []
		return keyNode === undefined || valueNode === undefined
			? []
			: [{ key: String(keyNode.value), keyNode, valueNode }]
	})
}

/** The 1-based line of a node. */
function lineOfNode(params: { text: string; node: Node }): number {
	return lineAt({ text: params.text, offset: params.node.offset })
}

/** What is wrong with a schema that is not the version: a number is a version and is named, anything else is not printed. */
function schemaProblemOf(value: unknown): string {
	const version = String(POLICY_SCHEMA_VERSION)
	if (typeof value !== 'number')
		return POLICY_SCHEMA_NOT_A_NUMBER_PROBLEM.replace('{version}', version)
	return POLICY_SCHEMA_UPGRADE_PROBLEM.replace('{value}', String(value)).replace(
		'{version}',
		version,
	)
}

/** The file-level findings of a parsed body: `schema`, the members and the shape of `settings` and `bounds`. */
function bodyFindingsOf(params: { text: string; file: string; root: Node }): ConfigFinding[] {
	const { text, file, root } = params
	if (root.type !== 'object') return [{ file, line: 1, problem: POLICY_NOT_OBJECT_PROBLEM }]
	const members = membersOf(root)
	const findings: ConfigFinding[] = []
	const schema = members.find((member) => member.key === CONFIG_SCHEMA_KEY)
	if (schema === undefined)
		findings.push({
			file,
			line: 1,
			key: CONFIG_SCHEMA_KEY,
			problem: fillMessage({
				template: POLICY_SCHEMA_MISSING_PROBLEM,
				values: { version: String(POLICY_SCHEMA_VERSION) },
			}),
		})
	else if (schema.valueNode.value !== POLICY_SCHEMA_VERSION)
		findings.push({
			file,
			line: lineOfNode({ text, node: schema.keyNode }),
			key: CONFIG_SCHEMA_KEY,
			problem: schemaProblemOf(schema.valueNode.value),
		})
	for (const member of members) {
		const known = (POLICY_MEMBERS as readonly string[]).includes(member.key)
		if (!known)
			findings.push({
				file,
				line: lineOfNode({ text, node: member.keyNode }),
				key: member.key,
				problem: POLICY_UNKNOWN_MEMBER_PROBLEM.replace('{member}', member.key),
			})
		else if (member.key !== CONFIG_SCHEMA_KEY && member.valueNode.type !== 'object')
			findings.push({
				file,
				line: lineOfNode({ text, node: member.keyNode }),
				key: member.key,
				problem: POLICY_MEMBER_NOT_OBJECT_PROBLEM.replace('{member}', member.key),
			})
	}
	return findings
}

/** One finding per key met again in the same object, anywhere in the tree, in text order. */
function duplicateKeyFindingsOf(params: {
	text: string
	file: string
	node: Node
}): ConfigFinding[] {
	const { text, file, node } = params
	const own: ConfigFinding[] = []
	if (node.type === 'object') {
		const seen = new Set<string>()
		for (const member of membersOf(node)) {
			if (seen.has(member.key))
				own.push({
					file,
					line: lineOfNode({ text, node: member.keyNode }),
					key: member.key,
					problem: fillMessage({
						template: POLICY_DUPLICATE_KEY_PROBLEM,
						values: { key: member.key },
					}),
				})
			seen.add(member.key)
		}
	}
	const nested = (
		node.type === 'object'
			? membersOf(node).map((member) => member.valueNode)
			: (node.children ?? [])
	).flatMap((child) => duplicateKeyFindingsOf({ text, file, node: child }))
	return [...own, ...nested].sort((earlier, later) => earlier.line - later.line)
}

/** The entries of an object member of the body, each with the line of its key. */
function entriesOf(params: { text: string; root: Node; member: string }): ConfigEntry[] {
	const found = membersOf(params.root).find((member) => member.key === params.member)
	if (found === undefined) return []
	return membersOf(found.valueNode).map((entry) => ({
		key: entry.key,
		value: getNodeValue(entry.valueNode),
		line: lineAt({ text: params.text, offset: entry.keyNode.offset }),
	}))
}

/** The policy file read strictly: its settings and bounds with their lines, its findings and its digest. */
export function readPolicyFile(params: { file: string }): PolicyFileRead {
	const { file } = params
	if (!existsSync(file)) return { missing: true, file }
	let text: string
	try {
		text = readFileSync(file, 'utf8')
	} catch (error) {
		const finding = {
			file,
			line: 1,
			problem: POLICY_NOT_STRICT_JSON_PROBLEM.replace('{reason}', errorReasonOf(error)),
		}
		return { missing: false, file, settings: [], bounds: [], findings: [finding] }
	}
	const errors: ParseError[] = []
	const root = parseTree(text, errors, { disallowComments: true, allowTrailingComma: false })
	const [first] = errors
	if (first !== undefined || root === undefined) {
		const offset = first === undefined ? 0 : errorOffsetOf({ text, error: first })
		const reason = first === undefined ? 'empty' : printParseErrorCode(first.error)
		const finding = {
			file,
			line: lineAt({ text, offset }),
			problem: POLICY_NOT_STRICT_JSON_PROBLEM.replace('{reason}', reason),
		}
		return { missing: false, file, settings: [], bounds: [], findings: [finding] }
	}
	const findings = [
		...bodyFindingsOf({ text, file, root }),
		...duplicateKeyFindingsOf({ text, file, node: root }),
	]
	const settings = entriesOf({ text, root, member: 'settings' })
	const bounds: PolicyBoundEntry[] = entriesOf({ text, root, member: 'bounds' }).map((entry) => ({
		path: entry.key,
		bound: entry.value,
		line: entry.line,
	}))
	if (findings.length > 0) return { missing: false, file, settings, bounds, findings }
	const digest = createHash('sha256')
		.update(stableJson(getNodeValue(root)))
		.digest('hex')
	return { missing: false, file, digest, settings, bounds, findings }
}
