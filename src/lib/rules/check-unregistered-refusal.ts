import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	COVERED_MODULES_FILE,
	SENTENCE_PATTERN,
	UNREADABLE_COVERED_LIST_MESSAGE,
	UNREGISTERED_REFUSAL_MESSAGE,
} from './check-unregistered-refusal.constants.ts'

import ts from 'typescript'

import type { RuleFinding } from './check-code-rules.types.ts'

/**
 * One finding per string literal, no-substitution template or template expression of a covered module whose text
 * (each static piece of a template on its own) holds two spaced words. Nothing for a file the list does not hold.
 */
export function findUnregisteredRefusals(params: {
	file: string
	sourceFile: ts.SourceFile
	covered: readonly string[]
}): RuleFinding[] {
	const { file, sourceFile, covered } = params
	if (!covered.includes(file)) return []
	const findings: RuleFinding[] = []
	function visit(node: ts.Node): void {
		const pieces = literalPiecesOf({ node })
		if (pieces !== undefined) {
			if (pieces.some((piece) => SENTENCE_PATTERN.test(piece)))
				findings.push(findingAt({ file, sourceFile, node }))
			// a template's spans hold expressions that may hold literals of their own
			if (ts.isTemplateExpression(node))
				node.templateSpans.forEach((span) => visit(span.expression))
			return
		}
		ts.forEachChild(node, visit)
	}
	visit(sourceFile)
	return findings
}

/**
 * The modules the package lists as covered, none when it has no list. A list that is no JSON array of strings is
 * one finding on the list file.
 */
export function readCoveredModules(params: { root: string }): readonly string[] | RuleFinding {
	const path = join(params.root, COVERED_MODULES_FILE)
	if (!existsSync(path)) return []
	let parsed: unknown
	try {
		parsed = JSON.parse(readFileSync(path, 'utf8'))
	} catch {
		return unreadableListFinding()
	}
	if (!Array.isArray(parsed) || !parsed.every((entry) => typeof entry === 'string'))
		return unreadableListFinding()
	return parsed
}

function literalPiecesOf(params: { node: ts.Node }): string[] | undefined {
	const { node } = params
	if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text]
	if (ts.isTemplateExpression(node))
		return [node.head.text, ...node.templateSpans.map((span) => span.literal.text)]
	return undefined
}

function findingAt(params: {
	file: string
	sourceFile: ts.SourceFile
	node: ts.Node
}): RuleFinding {
	const { line, character } = params.sourceFile.getLineAndCharacterOfPosition(
		params.node.getStart(params.sourceFile),
	)
	return {
		file: params.file,
		line: line + 1,
		column: character + 1,
		rule: 'unregistered-refusal',
		severity: 'error',
		message: UNREGISTERED_REFUSAL_MESSAGE,
	}
}

function unreadableListFinding(): RuleFinding {
	return {
		file: COVERED_MODULES_FILE,
		line: 1,
		column: 1,
		rule: 'unregistered-refusal',
		severity: 'error',
		message: UNREADABLE_COVERED_LIST_MESSAGE,
	}
}
