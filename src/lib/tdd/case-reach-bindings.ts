/**
 * The names a test file binds and writes, resolved by scope: which declarations a reference may read, and what feeds a
 * loop head or a callback parameter.
 */
import { writtenRootsAt } from '../rules/mutations.ts'
import { bindingNamesOf, isFunctionNode, isWithin } from '../rules/syntax-nodes.ts'

import ts from 'typescript'

import type { Feed } from './case-reach.types.ts'

/** Every variable, parameter, function, class, enum and namespace declaration of the file, by each name it declares. */
export function bindingsOf(source: ts.SourceFile): Map<string, ts.Node[]> {
	return nodesByName({ source, namesOf: declaredBy })
}

/** Every node of the file that writes, by the root name of each target it writes. */
export function assignmentsOf(source: ts.SourceFile): Map<string, ts.Node[]> {
	return nodesByName({ source, namesOf: writtenRootsAt })
}

/** The declarations whose scope holds `at`, outermost first: the last is the one the language reads there. */
export function visibleBindingsOf(params: {
	bindings: readonly ts.Node[]
	at: ts.Node
}): ts.Node[] {
	const { bindings, at } = params
	return bindings
		.map((node) => ({ node, scope: scopeOf(node) }))
		.filter(({ scope }) => isWithin({ node: at, container: scope }))
		.sort((left, right) => right.scope.end - right.scope.pos - (left.scope.end - left.scope.pos))
		.map(({ node }) => node)
}

/**
 * For the head of a `for ... of` / `for ... in`, the looped expression; for a parameter of a callback, what the call
 * taking it is made on and its other arguments. Undefined for any other declaration.
 */
export function feedOf(binding: ts.Node): Feed | undefined {
	if (ts.isParameter(binding)) return callbackFeedOf(binding.parent)
	const loop = binding.parent?.parent
	return ts.isVariableDeclaration(binding) &&
		(ts.isForOfStatement(loop) || ts.isForInStatement(loop))
		? { owner: loop, parts: [loop.expression] }
		: undefined
}

/** The root of a callee chain and the arguments of every call of it: `it`, a table, a condition. */
export function calleePartsOf(callee: ts.Expression): ts.Expression[] {
	if (ts.isCallExpression(callee)) return [...calleePartsOf(callee.expression), ...callee.arguments]
	if (ts.isPropertyAccessExpression(callee)) return calleePartsOf(callee.expression)
	return [callee]
}

function callbackFeedOf(callback: ts.Node): Feed | undefined {
	const call = callback.parent
	if (!ts.isCallExpression(call) || !call.arguments.some((argument) => argument === callback))
		return undefined
	const others = call.arguments.filter((argument) => !isFunctionNode(argument))
	return { owner: callback, parts: [...calleePartsOf(call.expression), ...others] }
}

/** The nodes of the file under each name `namesOf` gives for them. */
function nodesByName(params: {
	source: ts.SourceFile
	namesOf: (node: ts.Node) => string[]
}): Map<string, ts.Node[]> {
	const { source, namesOf } = params
	const found = new Map<string, ts.Node[]>()
	function visit(node: ts.Node): void {
		for (const name of namesOf(node)) found.set(name, [...(found.get(name) ?? []), node])
		ts.forEachChild(node, visit)
	}
	visit(source)
	return found
}

/** The names a declaration node declares; none for any other node. */
function declaredBy(node: ts.Node): string[] {
	if (ts.isVariableDeclaration(node) || ts.isParameter(node)) return bindingNamesOf(node.name)
	if (
		ts.isFunctionDeclaration(node) ||
		ts.isClassDeclaration(node) ||
		ts.isEnumDeclaration(node) ||
		ts.isModuleDeclaration(node)
	)
		return node.name && ts.isIdentifier(node.name) ? [node.name.text] : []
	return []
}

/** The node a declaration is seen in: its function for a parameter or a `var`, else the block or `for` holding it. */
function scopeOf(declaration: ts.Node): ts.Node {
	if (ts.isParameter(declaration)) return declaration.parent
	const hoisted =
		ts.isVariableDeclaration(declaration) &&
		!ts.isCatchClause(declaration.parent) &&
		(ts.getCombinedNodeFlags(declaration) & ts.NodeFlags.BlockScoped) === 0
	let node = declaration.parent
	while (!ts.isSourceFile(node) && !(hoisted ? holdsVarNames(node) : holdsBlockNames(node)))
		node = node.parent
	return node
}

function holdsVarNames(node: ts.Node): boolean {
	return isFunctionNode(node) || ts.isModuleBlock(node) || ts.isClassStaticBlockDeclaration(node)
}

function holdsBlockNames(node: ts.Node): boolean {
	return (
		ts.isBlock(node) ||
		ts.isModuleBlock(node) ||
		ts.isCaseBlock(node) ||
		ts.isCatchClause(node) ||
		ts.isIterationStatement(node, false)
	)
}
