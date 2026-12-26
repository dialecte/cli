import { posix } from 'node:path'

import { firstSyntaxErrorOf } from '../first-syntax-error.ts'
import { unwrapped } from '../rules/syntax-nodes.ts'
import {
	declaredNamesOf,
	exportsOf,
	importBindingsOf,
	typeOnlyExportsOf,
} from './additive-change-exports.ts'
import {
	BINDING_KEY_SEPARATOR,
	DEFAULT_SOURCE_SUFFIX,
	EVERY_OBJECT_MEMBERS,
	EXPORT_STAR_NAME,
	FOLDER_INDEX_FILE,
	KEY_PATH_SEPARATOR,
	NAMESPACE_IMPORT_NAME,
	RELATIVE_SPECIFIER_PREFIX,
	SIDE_EFFECT_IMPORT_NAME,
	SOURCE_SUFFIX_MAPPINGS,
} from './additive-change.constants.ts'
import { exportShapesOf, staticNameOf } from './export-shape.ts'

import ts from 'typescript'

import type {
	AdditiveChange,
	AdditiveChangeParams,
	AdditiveDeclineReason,
	ImportBinding,
	LackingReadNamesParams,
	TargetBinding,
} from './additive-change.types.ts'
import type { ExportShape } from './export-shape.types.ts'
import type { ModuleResolver } from './tdd.types.ts'

/** Whether the lot's text of a modified file only adds declarations to the base's text, read through the syntax tree. */
export function isAdditiveChange(params: AdditiveChangeParams): AdditiveChange {
	const { file, baseText, lotText, resolves } = params
	const base = parseText({ file, text: baseText })
	const lot = parseText({ file, text: lotText })
	if (firstSyntaxErrorOf({ source: base })) return { additive: false, reason: 'syntax' }
	const baseExports = exportsOf(base)
	if (firstSyntaxErrorOf({ source: lot })) return { additive: false, reason: 'syntax', baseExports }
	const reason = declineReasonOf({ file, base, lot, baseExports, resolves })
	return reason ? { additive: false, reason, baseExports } : { additive: true, baseExports }
}

/** The text parsed, parents set, nothing checked. */
function parseText(params: { file: string; text: string }): ts.SourceFile {
	return ts.createSourceFile(params.file, params.text, ts.ScriptTarget.Latest, true)
}

/** Why the lot's text is not an addition to the base's; undefined when it is. Precedence: import, removed/changed, added. */
function declineReasonOf(params: {
	file: string
	base: ts.SourceFile
	lot: ts.SourceFile
	baseExports: string[]
	resolves: (path: string) => boolean
}): AdditiveDeclineReason | undefined {
	const { file, base, lot, baseExports, resolves } = params
	const baseKeys = new Set(importBindingsOf(base).map(bindingKey))
	const lotBindings = importBindingsOf(lot)
	const lotKeys = new Set(lotBindings.map(bindingKey))
	if ([...baseKeys].some((key) => !lotKeys.has(key))) return 'import'
	const addedBindings = lotBindings.filter((binding) => !baseKeys.has(bindingKey(binding)))
	const { unmatched, added } = matchStatements({ base, lot })
	function unresolved(request: { module: string; typeOnly: boolean }): boolean {
		return !request.typeOnly && !isResolved({ file, specifier: request.module, resolves })
	}
	if (addedBindings.some(unresolved)) return 'import'
	if (added.flatMap((statement) => exportFromOf(statement) ?? []).some(unresolved)) return 'import'
	if (unmatched.length > 0) return removedOrChanged({ unmatched, lot })
	const taken = new Set([...identifierNamesOf(base), ...baseExports])
	const importClash = addedBindings.some((binding) =>
		binding.local === '' ? true : !binding.typeOnly && taken.has(binding.local),
	)
	if (importClash || added.some((statement) => !isNewDeclaration({ statement, taken })))
		return 'added'
	return undefined
}

/** `removed` when every unmatched base statement declares only names the lot lost, else `changed`. */
function removedOrChanged(params: {
	unmatched: ts.Statement[]
	lot: ts.SourceFile
}): 'removed' | 'changed' {
	const present = new Set([...identifierNamesOf(params.lot), ...exportsOf(params.lot)])
	const gone = params.unmatched.every((statement) => {
		const names = declaredNamesOf(statement)
		return names.length > 0 && names.every((name) => !present.has(name))
	})
	return gone ? 'removed' : 'changed'
}

/**
 * The base's non-import statements each matched to a lot statement of the same text (a multiset), and what is left on
 * each side: the base's `unmatched`, the lot's `added`. A statement's text runs from its first token to its last.
 */
function matchStatements(params: { base: ts.SourceFile; lot: ts.SourceFile }): {
	unmatched: ts.Statement[]
	added: ts.Statement[]
} {
	const pool = new Map<string, ts.Statement[]>()
	for (const statement of nonImportsOf(params.lot)) {
		const text = statement.getText(params.lot)
		pool.set(text, [...(pool.get(text) ?? []), statement])
	}
	const unmatched: ts.Statement[] = []
	for (const statement of nonImportsOf(params.base)) {
		const matches = pool.get(statement.getText(params.base))
		if (matches?.shift() === undefined) unmatched.push(statement)
	}
	return { unmatched, added: [...pool.values()].flat() }
}

/** The statements that are not import declarations, in order. */
function nonImportsOf(source: ts.SourceFile): ts.Statement[] {
	return source.statements.filter((statement) => !ts.isImportDeclaration(statement))
}

/** Whether the added statement is a declaration (or export) whose names are all unused in the base. */
function isNewDeclaration(params: { statement: ts.Statement; taken: Set<string> }): boolean {
	const { statement, taken } = params
	return isAddableKind(statement) && declaredNamesOf(statement).every((name) => !taken.has(name))
}

/** The statement kinds a lot may add. */
function isAddableKind(statement: ts.Statement): boolean {
	if (ts.isModuleDeclaration(statement)) return ts.isIdentifier(statement.name)
	if (ts.isExportAssignment(statement)) return statement.isExportEquals !== true
	return (
		ts.isVariableStatement(statement) ||
		ts.isFunctionDeclaration(statement) ||
		ts.isClassDeclaration(statement) ||
		ts.isEnumDeclaration(statement) ||
		ts.isInterfaceDeclaration(statement) ||
		ts.isTypeAliasDeclaration(statement) ||
		ts.isExportDeclaration(statement)
	)
}

/** The names the file reads or declares as identifiers; a name only after a dot, a property name or in a property signature is left out (it cannot be shadowed). */
function identifierNamesOf(source: ts.SourceFile): Set<string> {
	const names = new Set<string>()
	function visit(node: ts.Node): void {
		if (ts.isIdentifier(node) && !isPropertyNameSide(node)) names.add(node.text)
		ts.forEachChild(node, visit)
	}
	visit(source)
	return names
}

/** The identifier is the name side of a property access, property assignment or property signature. */
function isPropertyNameSide(node: ts.Identifier): boolean {
	const { parent } = node
	return (
		(ts.isPropertyAccessExpression(parent) ||
			ts.isPropertyAssignment(parent) ||
			ts.isPropertySignature(parent)) &&
		parent.name === node
	)
}

/** What identifies a binding: its module, imported name, local name and whether it is erased. */
function bindingKey(binding: ImportBinding): string {
	return [binding.module, binding.imported, binding.local, binding.typeOnly].join(
		BINDING_KEY_SEPARATOR,
	)
}

/** The module an `export ... from` reads, with whether it is erased at run time; undefined for any other statement. */
function exportFromOf(
	statement: ts.Statement,
): { module: string; typeOnly: boolean }[] | undefined {
	if (!ts.isExportDeclaration(statement)) return undefined
	const specifier = statement.moduleSpecifier
	if (specifier === undefined || !ts.isStringLiteral(specifier)) return undefined
	const clause = statement.exportClause
	const erased =
		statement.isTypeOnly ||
		(clause !== undefined &&
			ts.isNamedExports(clause) &&
			clause.elements.length > 0 &&
			clause.elements.every((element) => element.isTypeOnly))
	return [{ module: specifier.text, typeOnly: erased }]
}

/** Whether the specifier names a file the base copy or the overlay holds: a relative one tries the mapped paths, any other passes. */
function isResolved(params: {
	file: string
	specifier: string
	resolves: (path: string) => boolean
}): boolean {
	const { file, specifier, resolves } = params
	if (!specifier.startsWith(RELATIVE_SPECIFIER_PREFIX)) return true
	return candidatePathsOf({ file, specifier }).some(resolves)
}

/** The paths a relative specifier read from `file` may name: as written, `.js` mapped to `.ts`, plus `.ts`, then its index. */
function candidatePathsOf(params: { file: string; specifier: string }): string[] {
	const path = posix.join(posix.dirname(params.file), params.specifier)
	const mapped = SOURCE_SUFFIX_MAPPINGS.filter(([written]) => path.endsWith(written)).map(
		([written, source]) => path.slice(0, -written.length) + source,
	)
	return [path, ...mapped, path + DEFAULT_SOURCE_SUFFIX, posix.join(path, FOLDER_INDEX_FILE)]
}

/**
 * The names each target lacks that the text reads, by target in `targets` order, each list sorted and unique. A target
 * the base does not hold lacks every name read; a base `export *` or a base that does not parse lacks none. A held
 * target lacks only the names the lot's text supplies: exported as a value, or through a lot `export *`.
 */
export function lackingReadNamesOf(params: LackingReadNamesParams): Map<string, string[]> {
	const { file, text, targets, baseTextOf, lotTextOf, resolveModule } = params
	const read = readNamesOf({
		file,
		text,
		targets,
		resolveModule,
		baseHolds: (target) => baseTextOf(target) !== undefined,
	})
	const lacking = new Map<string, string[]>()
	for (const target of targets) {
		const names = [...new Set(read.get(target) ?? [])].sort()
		const lackedNames =
			names.length === 0 ? [] : lackedNamesOf({ target, names, baseTextOf, lotTextOf })
		if (lackedNames.length > 0) lacking.set(target, lackedNames)
	}
	return lacking
}

/**
 * The dotted keys each target lacks that the text reads, by target in `targets` order, each list sorted and unique:
 * the first member of a read path the base's exported object does not hold, when that object is closed and the lot's
 * writes it. A target the base does not hold lacks names, never keys; a text that does not parse lacks none.
 */
export function lackingReadKeysOf(params: LackingReadNamesParams): Map<string, string[]> {
	const { file, text, targets, baseTextOf, lotTextOf, resolveModule } = params
	const paths = readPathsOf({ file, text, targets, resolveModule })
	const lacking = new Map<string, string[]>()
	for (const target of targets) {
		const read = paths.get(target)
		const baseText = baseTextOf(target)
		if (read === undefined || baseText === undefined) continue
		const base = parseText({ file: target, text: baseText })
		const lot = parseText({ file: target, text: lotTextOf(target) })
		if (firstSyntaxErrorOf({ source: base }) || firstSyntaxErrorOf({ source: lot })) continue
		const baseShapes = exportShapesOf(base)
		const lotShapes = exportShapesOf(lot)
		const keys = read.flatMap((path) => lackedKeyOf({ path, baseShapes, lotShapes }) ?? [])
		if (keys.length > 0) lacking.set(target, [...new Set(keys)].sort())
	}
	return lacking
}

/** The dotted key at which a read path (an exported name, then members) leaves what the base holds, if the lot writes it. */
function lackedKeyOf(params: {
	path: readonly string[]
	baseShapes: Map<string, ExportShape>
	lotShapes: Map<string, ExportShape>
}): string | undefined {
	const { path, baseShapes, lotShapes } = params
	const [name, ...keys] = path
	let base = baseShapes.get(name)
	let lot = lotShapes.get(name)
	for (const [index, key] of keys.entries()) {
		if (!base || !lot || base.open) return undefined
		if (!base.members.has(key)) {
			const lacked = lot.members.has(key) && !EVERY_OBJECT_MEMBERS.includes(key)
			return lacked ? path.slice(0, index + 2).join(KEY_PATH_SEPARATOR) : undefined
		}
		base = base.members.get(key)
		lot = lot.members.get(key)
	}
	return undefined
}

/** The paths a text reads at run time from each target file: the imported name, then every static member after it. */
function readPathsOf(params: {
	file: string
	text: string
	targets: readonly string[]
	resolveModule?: ModuleResolver
}): Map<string, string[][]> {
	const { file, text, targets, resolveModule } = params
	const source = parseText({ file, text })
	const paths = new Map<string, string[][]>()
	for (const { binding, target } of targetBindingsOf({ file, source, targets, resolveModule })) {
		const head = binding.imported === NAMESPACE_IMPORT_NAME ? [] : [binding.imported]
		const read = referencesOf({ source, local: binding.local }).flatMap((reference) =>
			memberPathsOf(reference).map((members) => [...head, ...members]),
		)
		paths.set(target, [...(paths.get(target) ?? []), ...read])
	}
	return paths
}

/**
 * The member paths read from a reference: the static members after it, up to a member that is written, and one level
 * of destructuring of what they give (an element with a default or a rest names no key).
 */
function memberPathsOf(reference: ts.Identifier): string[][] {
	const keys: string[] = []
	let current: ts.Node = outermostOf(reference)
	for (;;) {
		const key = memberKeyOf(current)
		if (key === undefined) break
		current = outermostOf(current.parent)
		if (isWrittenMember(current)) return [keys]
		keys.push(key)
	}
	const { parent } = current
	if (
		!ts.isVariableDeclaration(parent) ||
		parent.initializer !== current ||
		!ts.isObjectBindingPattern(parent.name)
	)
		return [keys]
	const destructured = parent.name.elements.flatMap((element) => {
		const key = element.initializer ? undefined : elementKeyOf(element)
		return key === undefined ? [] : [[...keys, key]]
	})
	return [keys, ...destructured]
}

/** The node inside which `node` stands once every value wrapper around it is passed. */
function outermostOf(node: ts.Node): ts.Node {
	const { parent } = node
	return ts.isExpression(parent) && unwrapped(parent) !== parent ? outermostOf(parent) : node
}

/** The static key of the member access made on `node`; undefined when there is none or it is dynamic. */
function memberKeyOf(node: ts.Node): string | undefined {
	const { parent } = node
	if (ts.isPropertyAccessExpression(parent) && parent.expression === node) return parent.name.text
	if (ts.isElementAccessExpression(parent) && parent.expression === node)
		return ts.isStringLiteralLike(parent.argumentExpression)
			? parent.argumentExpression.text
			: undefined
	return undefined
}

/** Whether the member access is assigned or deleted, not read. */
function isWrittenMember(access: ts.Node): boolean {
	const { parent } = access
	if (ts.isDeleteExpression(parent)) return true
	return (
		ts.isBinaryExpression(parent) &&
		parent.left === access &&
		parent.operatorToken.kind === ts.SyntaxKind.EqualsToken
	)
}

/** The static key one element of an object binding pattern reads; undefined for a rest element or a computed key. */
function elementKeyOf(element: ts.BindingElement): string | undefined {
	return element.dotDotDotToken ? undefined : staticNameOf(element.propertyName ?? element.name)
}

/** Whether the lot supplies the name: any name through an `export *` or an unparsed text, else an exported non-type-only one. */
function lotSuppliesName(params: {
	name: string
	lotExports: string[] | undefined
	typeOnly: string[]
}): boolean {
	const { name, lotExports, typeOnly } = params
	return (
		lotExports === undefined ||
		lotExports.includes(EXPORT_STAR_NAME) ||
		(lotExports.includes(name) && !typeOnly.includes(name))
	)
}

/**
 * The read names of one target that its base text does not export and the lot's text does (`*`: the lot's exports hold
 * a name the base lacks). A lot `export *` may supply any name; a lot text that does not parse keeps its read names; a
 * name the lot exports only as a type is erased at run time and is left out.
 */
function lackedNamesOf(params: {
	target: string
	names: string[]
	baseTextOf: (target: string) => string | undefined
	lotTextOf: (target: string) => string
}): string[] {
	const { target, names, baseTextOf, lotTextOf } = params
	const baseText = baseTextOf(target)
	if (baseText === undefined) return names
	const base = parseText({ file: target, text: baseText })
	if (firstSyntaxErrorOf({ source: base })) return []
	const baseExports = exportsOf(base)
	if (baseExports.includes(EXPORT_STAR_NAME)) return []
	const lacksFromBase = names.filter(
		(name) => name === NAMESPACE_IMPORT_NAME || !baseExports.includes(name),
	)
	if (lacksFromBase.length === 0) return []
	const lot = parseText({ file: target, text: lotTextOf(target) })
	const lotParses = !firstSyntaxErrorOf({ source: lot })
	const lotExports = lotParses ? exportsOf(lot) : undefined
	const typeOnly = lotParses ? typeOnlyExportsOf(lot) : []
	const lackedNamed = names.filter(
		(name) =>
			name !== NAMESPACE_IMPORT_NAME &&
			!baseExports.includes(name) &&
			lotSuppliesName({ name, lotExports, typeOnly }),
	)
	if (!names.includes(NAMESPACE_IMPORT_NAME)) return lackedNamed
	const wholeLacks =
		lotExports === undefined ||
		lotExports.some((name) => !baseExports.includes(name) && !typeOnly.includes(name))
	return wholeLacks ? [...lackedNamed, NAMESPACE_IMPORT_NAME].sort() : lackedNamed
}

/**
 * The names a text reads at run time from each of the target files (a type-only import names nothing; a side-effect
 * import reads `*` of a target the base does not hold); a namespace import reads the names it reads, or every name
 * (`*`) when it is passed on. A specifier resolves through `resolveModule` first, a relative one then by its mapped
 * candidate paths. A target nothing imports is absent.
 */
function readNamesOf(params: {
	file: string
	text: string
	targets: readonly string[]
	resolveModule?: ModuleResolver
	baseHolds: (target: string) => boolean
}): Map<string, string[]> {
	const { file, text, targets, resolveModule, baseHolds } = params
	const source = parseText({ file, text })
	const names = new Map<string, string[]>()
	for (const { binding, target } of targetBindingsOf({ file, source, targets, resolveModule })) {
		const read = bindingReadsOf({ source, binding, held: baseHolds(target) })
		names.set(target, [...(names.get(target) ?? []), ...read])
	}
	return names
}

/** The bindings of the file's imports that are read at run time from a target file, each with that target. */
function targetBindingsOf(params: {
	file: string
	source: ts.SourceFile
	targets: readonly string[]
	resolveModule?: ModuleResolver
}): TargetBinding[] {
	const { file, source, targets, resolveModule } = params
	return importBindingsOf(source).flatMap((binding) => {
		if (binding.typeOnly) return []
		const target = targetOf({ file, specifier: binding.module, targets, resolveModule })
		return target === undefined ? [] : [{ binding, target }]
	})
}

/** The names one import binding reads; a side-effect import reads `*` only of a target the base does not hold. */
function bindingReadsOf(params: {
	source: ts.SourceFile
	binding: ImportBinding
	held: boolean
}): string[] {
	const { source, binding, held } = params
	if (binding.imported === SIDE_EFFECT_IMPORT_NAME) return held ? [] : [NAMESPACE_IMPORT_NAME]
	if (binding.imported === NAMESPACE_IMPORT_NAME)
		return namespaceReadsOf({ source, local: binding.local })
	return [binding.imported]
}

/** The target a specifier read from `file` names: the resolver's local file, else a relative specifier's candidate path. */
export function targetOf(params: {
	file: string
	specifier: string
	targets: readonly string[]
	/** Default: relative specifiers only. */
	resolveModule?: ModuleResolver
}): string | undefined {
	const { file, specifier, targets, resolveModule } = params
	const resolution = resolveModule?.({ specifier, from: file })
	if (resolution?.kind === 'local') return targets.find((path) => path === resolution.file)
	if (!specifier.startsWith(RELATIVE_SPECIFIER_PREFIX)) return undefined
	const candidates = candidatePathsOf({ file, specifier })
	return targets.find((path) => candidates.includes(path))
}

/** The names read through the namespace binding `local`. */
function namespaceReadsOf(params: { source: ts.SourceFile; local: string }): string[] {
	return referencesOf(params).flatMap(readNamesAt)
}

/** The run-time references to the binding `local`. */
function referencesOf(params: { source: ts.SourceFile; local: string }): ts.Identifier[] {
	return referencedIdentifiersOf(params.source).filter((node) => node.text === params.local)
}

/**
 * The identifiers a node reads at run time, one descent that enters neither an import declaration nor an erased type
 * node (a class `extends` and an instantiation expression are run-time reads, an `implements` and an interface
 * `extends` are not); a property name, a declared name and a label are no reference.
 */
export function referencedIdentifiersOf(root: ts.Node): ts.Identifier[] {
	const references: ts.Identifier[] = []
	function visit(node: ts.Node): void {
		if (ts.isImportDeclaration(node)) return
		if (ts.isExpressionWithTypeArguments(node)) {
			if (isRuntimeExpression(node)) visit(node.expression)
			return
		}
		if (ts.isTypeNode(node)) return
		if (ts.isIdentifier(node)) {
			if (!isNameOrDeclaration(node)) references.push(node)
			return
		}
		ts.forEachChild(node, visit)
	}
	visit(root)
	return references
}

/** Whether an expression with type arguments is read at run time: not an `implements` nor an interface `extends`. */
function isRuntimeExpression(node: ts.ExpressionWithTypeArguments): boolean {
	const { parent } = node
	if (!ts.isHeritageClause(parent)) return true
	return parent.token === ts.SyntaxKind.ExtendsKeyword && !ts.isInterfaceDeclaration(parent.parent)
}

/** The names the reference `node` to a namespace binding reads: a member, an element, destructured names, else `*`. */
function readNamesAt(node: ts.Identifier): string[] {
	const key = memberKeyOf(node)
	if (key !== undefined) return [key]
	const { parent } = node
	if (ts.isVariableDeclaration(parent) && parent.initializer === node)
		return destructuredNamesOf(parent.name)
	return [NAMESPACE_IMPORT_NAME]
}

/** The top-level property names an object binding pattern reads; `*` for any other name, a rest element or a computed key. */
function destructuredNamesOf(name: ts.BindingName): string[] {
	if (!ts.isObjectBindingPattern(name)) return [NAMESPACE_IMPORT_NAME]
	const keys = name.elements.map(elementKeyOf)
	return keys.every((key) => key !== undefined) ? (keys as string[]) : [NAMESPACE_IMPORT_NAME]
}

/** Whether the identifier is a name or a declaration, not a reference: a property or member name, a label, an exported alias or a local declared with the same spelling. */
function isNameOrDeclaration(node: ts.Identifier): boolean {
	const { parent } = node
	if (ts.isPropertyAccessExpression(parent) || ts.isPropertyAssignment(parent))
		return parent.name === node
	if (ts.isBindingElement(parent)) return parent.propertyName === node || parent.name === node
	if (ts.isExportSpecifier(parent)) return isExportSpecifierName({ node, parent })
	if (ts.isLabeledStatement(parent) || ts.isBreakOrContinueStatement(parent))
		return parent.label === node
	return (
		(ts.isPropertySignature(parent) ||
			ts.isMethodSignature(parent) ||
			ts.isMethodDeclaration(parent) ||
			ts.isPropertyDeclaration(parent) ||
			ts.isGetAccessorDeclaration(parent) ||
			ts.isSetAccessorDeclaration(parent) ||
			ts.isEnumMember(parent) ||
			ts.isJsxAttribute(parent) ||
			ts.isVariableDeclaration(parent) ||
			ts.isParameter(parent) ||
			ts.isFunctionDeclaration(parent) ||
			ts.isFunctionExpression(parent) ||
			ts.isClassDeclaration(parent) ||
			ts.isClassExpression(parent)) &&
		parent.name === node
	)
}

/** An export specifier's identifier that names something else's export: an alias's exported name, or either side of an `export ... from`. */
function isExportSpecifierName(params: {
	node: ts.Identifier
	parent: ts.ExportSpecifier
}): boolean {
	const { node, parent } = params
	if (parent.parent.parent.moduleSpecifier !== undefined) return true
	return parent.propertyName !== undefined && parent.name === node
}
