/**
 * The code of a test file that one of its cases reaches, read from the syntax tree: what the two readers of the names
 * a text reads are then given in place of the whole file.
 */
import { childNodesOf, isFunctionNode, isWithin, unwrapped } from '../rules/syntax-nodes.ts'
import { importBindingsOf } from './additive-change-exports.ts'
import { NAMESPACE_IMPORT_NAME, SIDE_EFFECT_IMPORT_NAME } from './additive-change.constants.ts'
import { referencedIdentifiersOf } from './additive-change.ts'
import {
	assignmentsOf,
	bindingsOf,
	calleePartsOf,
	feedOf,
	visibleBindingsOf,
} from './case-reach-bindings.ts'
import {
	CASE_FUNCTIONS,
	CASE_MODIFIERS,
	FIXTURE_SETTERS,
	HOOK_FUNCTIONS,
	IDENTIFIER_NAME_PATTERN,
	SOURCE_FILE_PATTERN,
	SUITE_FUNCTIONS,
	TABLE_MODIFIERS,
} from './tdd.constants.ts'
import {
	callbackStatementsOf,
	isModifierCall,
	isSuiteCallee,
	isTestCallee,
	parseTestSource,
	rootIdentifierOf,
	scriptKindOf,
	testCallNodeAt,
	testCallNodesOf,
} from './test-source.ts'

import ts from 'typescript'

import type { ImportBinding } from './additive-change.types.ts'
import type { CaseReachWalk, CaseRow, OwnRow } from './case-reach.types.ts'
import type { SourceLocation } from './tdd.types.ts'

/**
 * The code of the file one case reaches, as a source text of its own: the imports it uses, its call (one row of it for a
 * literal table), the hooks and statements around it, and every declaration of the file those name. Undefined when that
 * cannot be told: the caller then reads the whole file.
 */
export function caseTextOf(params: {
	file: string
	text: string
	location: SourceLocation | undefined
	/** The case's place among the cases reported at that location, and how many there are; none when the file holds one name twice. */
	row: CaseRow | undefined
}): string | undefined {
	const { file, text, location, row } = params
	if (!location || !SOURCE_FILE_PATTERN.test(file)) return undefined
	const source = parseTestSource({ text, kind: scriptKindOf(file) })
	const testCalls = testCallNodesOf(source)
	const call = testCallNodeAt({ source, location })
	if (!call || !testCalls.includes(call)) return undefined
	const suites = suitesAround(call)
	if (!suites) return undefined
	const declarations = bindingsOf(source)
	const assignments = assignmentsOf(source)
	const ownRow = ownRowOf({ declarations, assignments, call, row })
	const reached = new Set<ts.Node>()
	const parts: ts.Node[] = []
	function reach(node: ts.Node): void {
		if (reached.has(node)) return
		reached.add(node)
		parts.push(node)
	}
	for (const part of [...calleePartsOf(call.expression), ...call.arguments])
		reach(ownRow && part === ownRow.table ? ownRow.element : part)
	walkStatements({
		walk: { call, suites, testCalls, ownTable: ownRow?.declaration, reach },
		statements: source.statements,
		around: true,
	})
	const names = followNames({ call, declarations, assignments, parts, reach })
	return [
		...importLinesOf({ source, names }),
		...parts.map((part) => statementTextOf({ node: part, source })),
	].join('\n')
}

/** The suite calls around a test call, outermost first; undefined when it is no statement of the module or of a suite body. */
function suitesAround(call: ts.CallExpression): ts.CallExpression[] | undefined {
	const statement = call.parent
	if (!ts.isExpressionStatement(statement)) return undefined
	const block = statement.parent
	if (ts.isSourceFile(block)) return []
	const suite = block.parent?.parent
	if (
		!ts.isBlock(block) ||
		!suite ||
		!ts.isCallExpression(suite) ||
		!isSuiteCallee(suite.expression)
	)
		return undefined
	const outer = suitesAround(suite)
	return outer && [...outer, suite]
}

/** The case's own element of its literal table; undefined when the whole table is to be read. */
function ownRowOf(params: {
	declarations: Map<string, ts.Node[]>
	assignments: Map<string, ts.Node[]>
	call: ts.CallExpression
	row: CaseRow | undefined
}): OwnRow | undefined {
	const { declarations, assignments, call, row } = params
	const table = tableOf(call)
	if (!table || !row) return undefined
	const written = unwrapped(table)
	const declaration = ts.isIdentifier(written)
		? tableDeclarationOf({ declarations, name: written })
		: undefined
	// a table the file writes to may not hold its literal's elements
	if (
		declaration &&
		ts.isIdentifier(written) &&
		isWritten({ declarations, assignments, name: written.text, declaration })
	)
		return undefined
	const literal = declaration?.initializer ? unwrapped(declaration.initializer) : written
	if (!ts.isArrayLiteralExpression(literal)) return undefined
	const { elements } = literal
	if (elements.length !== row.count || elements.some(ts.isSpreadElement)) return undefined
	return { table, element: elements[row.index], declaration }
}

/** The table of `it.each(table)(...)` / `it.for(table)(...)`. */
function tableOf(call: ts.CallExpression): ts.Expression | undefined {
	const taking = call.expression
	return ts.isCallExpression(taking) &&
		ts.isPropertyAccessExpression(taking.expression) &&
		TABLE_MODIFIERS.includes(taking.expression.name.text)
		? taking.arguments[0]
		: undefined
}

/** The constant the table's name reads there; undefined when it reads anything else. */
function tableDeclarationOf(params: {
	declarations: Map<string, ts.Node[]>
	name: ts.Identifier
}): ts.VariableDeclaration | undefined {
	const { declarations, name } = params
	const bindings = declarations.get(name.text) ?? []
	const declaration = visibleBindingsOf({ bindings, at: name }).at(-1)
	return declaration &&
		ts.isVariableDeclaration(declaration) &&
		(ts.getCombinedNodeFlags(declaration) & ts.NodeFlags.Const) !== 0
		? declaration
		: undefined
}

/** Whether a write of the file writes that very declaration, not another one of its name. */
function isWritten(params: {
	declarations: Map<string, ts.Node[]>
	assignments: Map<string, ts.Node[]>
	name: string
	declaration: ts.Node
}): boolean {
	const { declarations, assignments, name, declaration } = params
	const bindings = declarations.get(name) ?? []
	return (assignments.get(name) ?? []).some(
		(write) => visibleBindingsOf({ bindings, at: write }).at(-1) === declaration,
	)
}

/**
 * Takes what the statements of the module, a suite body, a loop or an `if` run when the file loads, and the hooks of
 * the module and of the suites around the case (`around`).
 */
function walkStatements(params: {
	walk: CaseReachWalk
	statements: readonly ts.Statement[]
	around: boolean
}): void {
	const { walk, statements, around } = params
	for (const statement of statements) {
		if (ts.isExpressionStatement(statement) && ts.isCallExpression(statement.expression))
			walkCall({ walk, statement, call: statement.expression, around })
		else if (ts.isIterationStatement(statement, false) || ts.isIfStatement(statement))
			walkBranch({ walk, statement, around })
		else walkDeclaration({ walk, statement })
	}
}

/** A call statement: a hook or fixture setting, a test call, a suite, or any other call, run at load. */
function walkCall(params: {
	walk: CaseReachWalk
	statement: ts.Statement
	call: ts.CallExpression
	around: boolean
}): void {
	const { walk, statement, call, around } = params
	if (isHookCallee(call.expression)) {
		if (around) walk.reach(statement)
		else reachRunParts({ walk, call })
		return
	}
	if (call === walk.call) return
	if (isTestCallee(call.expression) && isCaseChain(call.expression)) {
		reachRunParts({ walk, call })
		return
	}
	const body = isSuiteChain(call.expression) ? callbackStatementsOf(call) : undefined
	if (!body) {
		walk.reach(statement)
		return
	}
	const holds = walk.suites.includes(call)
	if (!holds) reachRunParts({ walk, call })
	else
		for (const part of [...calleePartsOf(call.expression), ...call.arguments])
			if (!isFunctionNode(part)) walk.reach(part)
	walkStatements({ walk, statements: body, around: holds })
}

/** Every link of a callee chain is a case modifier: `it.skip.each(table)`, never `test.describe` or `test.override`. */
function isCaseChain(callee: ts.Expression): boolean {
	if (ts.isPropertyAccessExpression(callee))
		return CASE_MODIFIERS.includes(callee.name.text) && isCaseChain(callee.expression)
	if (!ts.isCallExpression(callee)) return true
	return (
		isModifierCall(callee) &&
		ts.isPropertyAccessExpression(callee.expression) &&
		isCaseChain(callee.expression.expression)
	)
}

/** `beforeEach(...)`, `test.aroundEach(...)`, or a fixture setting of a case function (`test.override(...)`). */
function isHookCallee(callee: ts.Expression): boolean {
	if (ts.isIdentifier(callee)) return HOOK_FUNCTIONS.includes(callee.text)
	if (!ts.isPropertyAccessExpression(callee)) return false
	const name = callee.name.text
	return (
		HOOK_FUNCTIONS.includes(name) ||
		(FIXTURE_SETTERS.includes(name) &&
			CASE_FUNCTIONS.includes(rootIdentifierOf(callee.expression) ?? ''))
	)
}

/** `describe(...)`, and a suite reached through a case function (`test.describe.each(table)(...)`). */
function isSuiteChain(callee: ts.Expression): boolean {
	if (isSuiteCallee(callee)) return true
	if (ts.isCallExpression(callee)) return isSuiteChain(callee.expression)
	return (
		ts.isPropertyAccessExpression(callee) &&
		((SUITE_FUNCTIONS.includes(callee.name.text) &&
			CASE_FUNCTIONS.includes(rootIdentifierOf(callee.expression) ?? '')) ||
			isSuiteChain(callee.expression))
	)
}

/** The table, title and options of another test or suite call that run something. */
function reachRunParts(params: { walk: CaseReachWalk; call: ts.CallExpression }): void {
	const { walk, call } = params
	for (const part of [...calleePartsOf(call.expression), ...call.arguments])
		if (!isFunctionNode(part) && runsAtLoad(part)) walk.reach(part)
}

/** A loop or an `if`: whole when it holds no test call, else its head and its body's own statements. */
function walkBranch(params: {
	walk: CaseReachWalk
	statement: ts.IterationStatement | ts.IfStatement
	around: boolean
}): void {
	const { walk, statement, around } = params
	if (!walk.testCalls.some((node) => isWithin({ node, container: statement }))) {
		walk.reach(statement)
		return
	}
	const bodies = ts.isIfStatement(statement)
		? [statement.thenStatement, statement.elseStatement]
		: [statement.statement]
	for (const head of childNodesOf(statement))
		if (!bodies.some((body) => body === head))
			if (ts.isVariableDeclarationList(head))
				for (const declaration of head.declarations) walk.reach(declaration)
			else walk.reach(head)
	for (const body of bodies)
		if (body)
			walkStatements({
				walk,
				statements: ts.isBlock(body) ? body.statements : [body],
				around,
			})
}

/**
 * Any other statement: a declaration is taken only for what it runs at load (else by name), an import by name, and
 * whatever declares nothing runs at load.
 */
function walkDeclaration(params: { walk: CaseReachWalk; statement: ts.Statement }): void {
	const { walk, statement } = params
	if (ts.isVariableStatement(statement)) {
		for (const declaration of statement.declarationList.declarations)
			if (declaration !== walk.ownTable && runsAtLoad(declaration)) walk.reach(declaration)
		return
	}
	if (ts.isFunctionDeclaration(statement) || ts.isImportDeclaration(statement)) return
	if (ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) return
	if (ts.isClassDeclaration(statement) || ts.isEnumDeclaration(statement)) {
		if (runsAtLoad(statement)) walk.reach(statement)
		return
	}
	walk.reach(statement)
}

/** Whether evaluating the node runs a call, a `new` or a tagged template outside a function (a class: its static part). */
function runsAtLoad(node: ts.Node): boolean {
	if (ts.isCallExpression(node) || ts.isNewExpression(node) || ts.isTaggedTemplateExpression(node))
		return true
	if (isFunctionNode(node)) return false
	if (ts.isClassDeclaration(node) || ts.isClassExpression(node))
		return [
			...(node.heritageClauses ?? []),
			...node.members.filter(
				(member) =>
					ts.isClassStaticBlockDeclaration(member) ||
					(ts.getCombinedModifierFlags(member) & ts.ModifierFlags.Static) !== 0,
			),
		].some(runsAtLoad)
	return ts.forEachChild(node, runsAtLoad) ?? false
}

/**
 * Follows the names the reached parts read, at any depth: to every declaration of the file whose scope holds the read,
 * to every write of one of those, and to what feeds a loop head or callback parameter the part reads from outside
 * itself (never one of the case's own call, whose table is read by row). Gives the names read.
 */
function followNames(params: {
	call: ts.CallExpression
	declarations: Map<string, ts.Node[]>
	assignments: Map<string, ts.Node[]>
	/** The parts reached so far: `reach` appends to it, and the loop reads what it appends. */
	parts: readonly ts.Node[]
	reach: (node: ts.Node) => void
}): Set<string> {
	const { call, declarations, assignments, parts, reach } = params
	const names = new Set<string>()
	for (const part of parts)
		for (const reference of referencedIdentifiersOf(part)) {
			const { text } = reference
			names.add(text)
			const bindings = declarations.get(text) ?? []
			const visible = visibleBindingsOf({ bindings, at: reference })
			for (const node of visible) if (!ts.isParameter(node)) reach(node)
			for (const write of assignments.get(text) ?? []) {
				const target = visibleBindingsOf({ bindings, at: write }).at(-1)
				if (target ? visible.includes(target) : visible.length === 0) reach(write)
			}
			const read = visible.at(-1)
			const feed = read && feedOf(read)
			if (
				feed &&
				!isWithin({ node: feed.owner, container: part }) &&
				!isWithin({ node: feed.owner, container: call })
			)
				for (const source of feed.parts) reach(source)
		}
	return names
}

/** The imports cut to what is read: each binding named by a part, and every side-effect import. */
function importLinesOf(params: { source: ts.SourceFile; names: Set<string> }): string[] {
	return importBindingsOf(params.source)
		.filter(
			(binding) =>
				!binding.typeOnly &&
				(binding.imported === SIDE_EFFECT_IMPORT_NAME || params.names.has(binding.local)),
		)
		.map(importLineOf)
}

/** One binding as an import statement of its own. */
function importLineOf(binding: ImportBinding): string {
	const module = JSON.stringify(binding.module)
	if (binding.imported === SIDE_EFFECT_IMPORT_NAME) return `import ${module}`
	const clause =
		binding.imported === NAMESPACE_IMPORT_NAME
			? `* as ${binding.local}`
			: `{ ${importedNameOf(binding.imported)} as ${binding.local} }`
	return `import ${clause} from ${module}`
}

/** An imported name as an import clause writes it: itself, or quoted when it is no identifier. */
function importedNameOf(name: string): string {
	return IDENTIFIER_NAME_PATTERN.test(name) ? name : JSON.stringify(name)
}

/** A reached part written as a statement: itself, a declaration under `let`, an expression held in an array. */
function statementTextOf(params: { node: ts.Node; source: ts.SourceFile }): string {
	const { node, source } = params
	const text = node.getText(source)
	if (ts.isVariableDeclaration(node)) return `let ${text}`
	return ts.isStatement(node) ? text : `;[${text}]`
}
