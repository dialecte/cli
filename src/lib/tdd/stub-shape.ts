/** The stub shape: the one production change a test-writer station may make. */
import { firstSyntaxErrorOf } from '../first-syntax-error.ts'
import {
	BLANK_LINE_PATTERN,
	NOT_IMPLEMENTED_PATTERN,
	SOURCE_FILE_PATTERN,
	STUB_ERROR_CLASS,
} from './tdd.constants.ts'
import { scriptKindOf } from './test-source.ts'

import ts from 'typescript'

import type { Classes } from './stub-shape.types.ts'

/** True when `before` becomes `after` by stubs and type declarations alone. */
export function stubOnlyChange(params: { file: string; before: string; after: string }): boolean {
	const { file, before, after } = params
	if (!SOURCE_FILE_PATTERN.test(file)) return false
	const old = parse({ file, text: before })
	const next = parse({ file, text: after })
	// a file the parser cannot read cleanly is never a stub
	if (firstSyntaxErrorOf({ source: next }) !== undefined) return false
	const classes = classesOf(old)
	const removedOld = removableNodesOf({ source: old, classes })
	const removedNew = removableNodesOf({ source: next, classes })
	if (takesAName({ old, removedOld, next, removedNew })) return false
	if (doublesAMember({ source: next, removed: new Set(removedNew) })) return false
	if (inventsAConstructor({ old, next })) return false
	const remainders = [
		remainderOf({ source: old, removed: removedOld }),
		remainderOf({ source: next, removed: removedNew }),
	]
	// a whole file added or deleted: the comments left of it are no code
	if (before === '' || after === '') return remainders.every(({ text }) => holdsNoCode(text))
	const seams = new Set(remainders.flatMap((remainder) => remainder.seams))
	const [left, right] = remainders.map(({ text }) => collapsedAt({ text, seams }))
	return left === right
}

/** True when the text is whitespace and comments alone. */
function holdsNoCode(text: string): boolean {
	const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, text)
	return scanner.scan() === ts.SyntaxKind.EndOfFileToken
}

function parse(params: { file: string; text: string }): ts.SourceFile {
	const { file, text } = params
	return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKindOf(file))
}

/** The classes of `before`: those that are wholly stubs are no existing code, the others are. */
function classesOf(source: ts.SourceFile): Classes {
	const real = new Set<string>()
	const shells = new Set<string>()
	for (const owner of source.statements.filter(ts.isClassDeclaration)) {
		const shell = isStubClass({ owner, classes: { real, shells }, shell: true })
		const names = shell ? shells : real
		names.add(classNameOf(owner))
	}
	return { real, shells }
}

/** The statements, and the class members, a stub-only change may add, edit or remove; in source order. */
function removableNodesOf(params: { source: ts.SourceFile; classes: Classes }): ts.Node[] {
	const { source, classes } = params
	return source.statements.flatMap(function removableOf(statement): ts.Node[] {
		if (isRemovableStatement({ statement, classes })) return [statement]
		if (!ts.isClassDeclaration(statement)) return []
		return statement.members.filter((member) =>
			isRemovableMember({ member, owner: statement, classes }),
		)
	})
}

function isRemovableStatement(params: { statement: ts.Statement; classes: Classes }): boolean {
	const { statement, classes } = params
	if (ts.isTypeAliasDeclaration(statement) || ts.isInterfaceDeclaration(statement)) return true
	if (ts.isImportDeclaration(statement)) return statement.importClause?.isTypeOnly === true
	if (ts.isExportDeclaration(statement)) return statement.isTypeOnly
	if (hasModifier({ node: statement, kind: ts.SyntaxKind.DeclareKeyword })) return true
	if (ts.isFunctionDeclaration(statement)) return !statement.body || isStub(statement)
	if (ts.isVariableStatement(statement)) return isStubConst(statement)
	if (!ts.isClassDeclaration(statement)) return false
	const shell = classes.shells.has(classNameOf(statement))
	return isStubClass({ owner: statement, classes, shell })
}

/** A body of one statement, `throw new Error('not implemented...')`, and no decorated parameter. */
function isStub(node: ts.FunctionLikeDeclaration): boolean {
	const { body } = node
	if (!body || !ts.isBlock(body) || body.statements.length !== 1) return false
	const [only] = body.statements
	if (!ts.isThrowStatement(only) || !only.expression || !ts.isNewExpression(only.expression))
		return false
	const { expression, arguments: given } = only.expression
	const message = given?.length === 1 ? given[0] : undefined
	return (
		ts.isIdentifier(expression) &&
		expression.text === STUB_ERROR_CLASS &&
		message !== undefined &&
		ts.isStringLiteralLike(message) &&
		NOT_IMPLEMENTED_PATTERN.test(message.text) &&
		!node.parameters.some(isDecorated)
	)
}

/** An exported `const` whose every initializer is a stub arrow or function expression. */
function isStubConst(statement: ts.VariableStatement): boolean {
	const { declarationList } = statement
	return (
		hasModifier({ node: statement, kind: ts.SyntaxKind.ExportKeyword }) &&
		(declarationList.flags & ts.NodeFlags.Const) !== 0 &&
		declarationList.declarations.every(function isStubDeclaration({ initializer }) {
			return (
				initializer !== undefined &&
				(ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer)) &&
				isStub(initializer)
			)
		})
	)
}

/**
 * A class holding only removable members and typed properties with no value; one that is a shell in `before` may also
 * hold a constructor that does nothing of its own.
 */
function isStubClass(params: {
	owner: ts.ClassDeclaration
	classes: Classes
	shell: boolean
}): boolean {
	const { owner, classes, shell } = params
	const extended = (owner.heritageClauses ?? []).flatMap((clause) => [...clause.types])
	return (
		!isDecorated(owner) &&
		extended.every((type) => isPlainReference(type.expression)) &&
		owner.members.every(
			(member) =>
				isTypedProperty(member) ||
				(shell && isInertConstructor(member)) ||
				isRemovableMember({ member, owner, classes }),
		)
	)
}

/**
 * True when a class of `after` holds a constructor that is no stub and that `before`'s class of that name does not hold
 * with the same text: what `super(...)` is given is real code.
 */
function inventsAConstructor(params: { old: ts.SourceFile; next: ts.SourceFile }): boolean {
	const held = new Set(inertConstructorsOf(params.old))
	return inertConstructorsOf(params.next).some((each) => !held.has(each))
}

/** Each constructor that does nothing of its own, as its class name and its text. */
function inertConstructorsOf(source: ts.SourceFile): string[] {
	return source.statements
		.filter(ts.isClassDeclaration)
		.flatMap((owner) =>
			owner.members
				.filter(isInertConstructor)
				.map((member) => `${classNameOf(owner)} ${member.getText(source)}`),
		)
}

/** A constructor with no decorated or property parameter, empty or only `super(...)`. */
function isInertConstructor(member: ts.ClassElement): boolean {
	if (!ts.isConstructorDeclaration(member) || !member.body || isDecorated(member)) return false
	if (member.parameters.some((parameter) => parameter.modifiers !== undefined)) return false
	const [first, ...rest] = member.body.statements
	if (first === undefined) return true
	return (
		rest.length === 0 &&
		ts.isExpressionStatement(first) &&
		ts.isCallExpression(first.expression) &&
		first.expression.expression.kind === ts.SyntaxKind.SuperKeyword
	)
}

/**
 * A bodiless signature, an abstract property or a method, accessor or constructor stub. A constructor, and any stub of
 * a class that extends another, is removable only in a class `before` does not hold: it would shadow real code.
 */
function isRemovableMember(params: {
	member: ts.ClassElement
	owner: ts.ClassDeclaration
	classes: Classes
}): boolean {
	const { member, owner, classes } = params
	if (isDecorated(member) || hasComputedName(member)) return false
	if (ts.isPropertyDeclaration(member))
		return hasModifier({ node: member, kind: ts.SyntaxKind.AbstractKeyword }) && !member.initializer
	const callable =
		ts.isMethodDeclaration(member) || ts.isConstructorDeclaration(member) || ts.isAccessor(member)
	if (!callable) return false
	if (!member.body) return true
	if (!isStub(member)) return false
	const extending = owner.heritageClauses?.some(
		(clause) => clause.token === ts.SyntaxKind.ExtendsKeyword,
	)
	const shadows = ts.isConstructorDeclaration(member) || extending === true
	return !shadows || !classes.real.has(classNameOf(owner))
}

/** True when a removed stub member of a class that stays has the name and static-ness of a member that stays. */
function doublesAMember(params: { source: ts.SourceFile; removed: ReadonlySet<ts.Node> }): boolean {
	const { source, removed } = params
	const owners = source.statements.filter(ts.isClassDeclaration)
	return owners.some(function hasDouble({ members }) {
		const kept = new Set(members.filter((each) => !removed.has(each)).flatMap(memberKeysOf))
		const stubs = members.filter(
			(each) => removed.has(each) && (each as ts.MethodDeclaration).body !== undefined,
		)
		return stubs.flatMap(memberKeysOf).some((key) => kept.has(key))
	})
}

/** The name a member takes, static and instance names apart; none for one with no name. */
function memberKeysOf(member: ts.ClassElement): string[] {
	const { name } = member
	if (name === undefined || ts.isComputedPropertyName(name)) return []
	const isStatic = hasModifier({ node: member, kind: ts.SyntaxKind.StaticKeyword })
	return [`${isStatic} ${name.text}`]
}

function isTypedProperty(member: ts.ClassElement): boolean {
	return (
		ts.isPropertyDeclaration(member) &&
		member.type !== undefined &&
		member.initializer === undefined &&
		!isDecorated(member) &&
		!hasComputedName(member)
	)
}

function isPlainReference(expression: ts.Expression): boolean {
	if (ts.isPropertyAccessExpression(expression)) return isPlainReference(expression.expression)
	return ts.isIdentifier(expression)
}

function hasModifier(params: { node: ts.Node; kind: ts.SyntaxKind }): boolean {
	const { modifiers } = params.node as ts.Node & { modifiers?: ts.NodeArray<ts.ModifierLike> }
	return modifiers?.some((modifier) => modifier.kind === params.kind) ?? false
}

function isDecorated(node: ts.Node): boolean {
	return hasModifier({ node, kind: ts.SyntaxKind.Decorator })
}

function hasComputedName(member: ts.ClassElement): boolean {
	return member.name !== undefined && ts.isComputedPropertyName(member.name)
}

function classNameOf(node: ts.ClassDeclaration): string {
	return node.name?.text ?? ''
}

/**
 * True when a stub takes a name the code already uses: one a statement left in `before` declares, or, for a new stub,
 * one the code left in `after` refers to.
 */
function takesAName(params: {
	old: ts.SourceFile
	removedOld: readonly ts.Node[]
	next: ts.SourceFile
	removedNew: readonly ts.Node[]
}): boolean {
	const { old, removedOld, next, removedNew } = params
	const stubs = removedNew.flatMap(stubNamesOf)
	const declared = new Set(
		old.statements.filter((each) => !removedOld.includes(each)).flatMap(declaredNamesOf),
	)
	if (stubs.some((name) => declared.has(name))) return true
	const known = new Set(removedOld.flatMap(stubNamesOf))
	const referred = referencesOf({ source: next, removed: new Set(removedNew) })
	return stubs.some((name) => !known.has(name) && referred.has(name))
}

/** The names a removed stub gives the module; none for a type, a signature or a member. */
function stubNamesOf(node: ts.Node): string[] {
	if (hasModifier({ node, kind: ts.SyntaxKind.DeclareKeyword })) return []
	if (ts.isFunctionDeclaration(node)) return node.body && node.name ? [node.name.text] : []
	if (ts.isClassDeclaration(node)) return node.name ? [node.name.text] : []
	return ts.isVariableStatement(node) ? declaredNamesOf(node) : []
}

/** The names a top-level statement binds. */
function declaredNamesOf(statement: ts.Statement): string[] {
	if (ts.isVariableStatement(statement))
		return statement.declarationList.declarations.flatMap(({ name }) => boundNamesOf(name))
	if (ts.isImportDeclaration(statement)) {
		const { name, namedBindings } = statement.importClause ?? {}
		const named = !namedBindings
			? []
			: ts.isNamespaceImport(namedBindings)
				? [namedBindings.name]
				: namedBindings.elements.map((element) => element.name)
		return [...(name ? [name] : []), ...named].map((each) => each.text)
	}
	const { name } = statement as ts.Statement & { name?: ts.Node }
	return name && ts.isIdentifier(name) ? [name.text] : []
}

function boundNamesOf(name: ts.BindingName): string[] {
	if (ts.isIdentifier(name)) return [name.text]
	return name.elements.flatMap((element) =>
		ts.isBindingElement(element) ? boundNamesOf(element.name) : [],
	)
}

/** The identifiers used as references outside the removed nodes. */
function referencesOf(params: {
	source: ts.SourceFile
	removed: ReadonlySet<ts.Node>
}): ReadonlySet<string> {
	const names = new Set<string>()
	function visit(node: ts.Node): void {
		if (params.removed.has(node)) return
		if (ts.isIdentifier(node) && isReference(node)) names.add(node.text)
		ts.forEachChild(node, visit)
	}
	visit(params.source)
	return names
}

/** False for an identifier that names a property, a member, a binding or a label. */
function isReference(node: ts.Identifier): boolean {
	const { parent } = node
	if (ts.isShorthandPropertyAssignment(parent)) return true
	if (ts.isExportSpecifier(parent)) return node === (parent.propertyName ?? parent.name)
	if (ts.isQualifiedName(parent)) return node !== parent.right
	const { name, propertyName, label } = parent as ts.Node & {
		name?: ts.Node
		propertyName?: ts.Node
		label?: ts.Node
	}
	return node !== name && node !== propertyName && node !== label
}

/**
 * The text without the removed nodes, each with its trivia after the last blank line before it, and where each was
 * taken out, counted in characters that are no whitespace.
 */
function remainderOf(params: { source: ts.SourceFile; removed: readonly ts.Node[] }): {
	text: string
	seams: number[]
} {
	const { source } = params
	const seams: number[] = []
	let text = ''
	let kept = 0
	for (const node of params.removed) {
		text += source.text.slice(kept, removalStartOf({ node, source }))
		seams.push(text.replace(/\s+/g, '').length)
		kept = node.getEnd()
	}
	return { text: text + source.text.slice(kept), seams }
}

function removalStartOf(params: { node: ts.Node; source: ts.SourceFile }): number {
	const { node, source } = params
	const full = node.getFullStart()
	// a comment on the line of the code before the node is that code's
	const trailing = full > 0 ? ts.getTrailingCommentRanges(source.text, full) : undefined
	const from = trailing?.at(-1)?.end ?? full
	const trivia = source.text.slice(from, node.getStart(source))
	const blank = [...trivia.matchAll(BLANK_LINE_PATTERN)].at(-1)
	return blank ? from + blank.index + blank[0].length + 1 : from
}

/** The text with the whitespace at each seam made one line break, its ends trimmed. */
function collapsedAt(params: { text: string; seams: ReadonlySet<number> }): string {
	const characters = params.text.match(/\S/g) ?? []
	const gaps = params.text.split(/\S/)
	return gaps
		.map((gap, index) => (params.seams.has(index) ? '\n' : gap) + (characters[index] ?? ''))
		.join('')
		.trim()
}
