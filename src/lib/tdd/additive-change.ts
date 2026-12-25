import { posix } from 'node:path'

import { firstSyntaxErrorOf } from '../first-syntax-error.ts'
import {
	BINDING_KEY_SEPARATOR,
	DEFAULT_EXPORT_NAME,
	DEFAULT_SOURCE_SUFFIX,
	EXPORT_STAR_NAME,
	FOLDER_INDEX_FILE,
	NAMESPACE_IMPORT_NAME,
	RELATIVE_SPECIFIER_PREFIX,
	SIDE_EFFECT_IMPORT_NAME,
	SOURCE_SUFFIX_MAPPINGS,
} from './additive-change.constants.ts'

import ts from 'typescript'

import type {
	AdditiveChange,
	AdditiveChangeParams,
	AdditiveDeclineReason,
	ExportEntry,
	ImportBinding,
	LackingReadNamesParams,
	TargetsLackingReadNamesParams,
} from './additive-change.types.ts'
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

/** The names a statement declares or exports (an export list: its local and exported names); none for an expression. */
function declaredNamesOf(statement: ts.Statement): string[] {
	if (ts.isVariableStatement(statement))
		return statement.declarationList.declarations.flatMap((declaration) =>
			bindingNamesOf(declaration.name),
		)
	if (ts.isExportAssignment(statement)) return [DEFAULT_EXPORT_NAME]
	if (ts.isExportDeclaration(statement)) return exportListNamesOf(statement)
	if (hasModifier({ node: statement, kind: ts.SyntaxKind.DefaultKeyword }))
		return [DEFAULT_EXPORT_NAME]
	const name = (statement as { name?: ts.Node }).name
	return name && ts.isIdentifier(name) ? [name.text] : []
}

/** The local and exported names an export declaration's clause lists. */
function exportListNamesOf(statement: ts.ExportDeclaration): string[] {
	const clause = statement.exportClause
	if (clause === undefined) return []
	if (ts.isNamespaceExport(clause)) return [clause.name.text]
	return clause.elements.flatMap((element) => [
		element.name.text,
		...(element.propertyName ? [element.propertyName.text] : []),
	])
}

/** The identifiers a binding name (possibly a destructuring pattern) declares. */
function bindingNamesOf(name: ts.BindingName): string[] {
	if (ts.isIdentifier(name)) return [name.text]
	return name.elements.flatMap((element) =>
		ts.isOmittedExpression(element) ? [] : bindingNamesOf(element.name),
	)
}

/** The names the file exports, in order; `*` when an `export *` lets any name through. */
function exportsOf(source: ts.SourceFile): string[] {
	return [...new Set(exportEntriesOf(source).map((entry) => entry.name))]
}

/**
 * The names the file exports only as a type, never as a value: an interface or type alias, an `export type` list, an
 * inline `type` specifier, or a local list name declared only through an interface or type alias. A binding imported
 * without `type` and passed on, and a re-export from another module, are value exports.
 */
function typeOnlyExportsOf(source: ts.SourceFile): string[] {
	const entries = exportEntriesOf(source)
	const values = new Set(entries.filter((entry) => !entry.typeOnly).map((entry) => entry.name))
	return [...new Set(entries.map((entry) => entry.name))].filter((name) => !values.has(name))
}

/** The one exports reader: every exported name in order, with whether that export is erased at run time. */
function exportEntriesOf(source: ts.SourceFile): ExportEntry[] {
	const valueLocals = valueLocalsOf(source)
	const typeLocals = typeLocalsOf(source)
	function isTypeLocal(name: string): boolean {
		return typeLocals.has(name) && !valueLocals.has(name)
	}
	return source.statements.flatMap((statement): ExportEntry[] => {
		if (ts.isExportAssignment(statement))
			return [{ name: statement.isExportEquals ? 'export=' : DEFAULT_EXPORT_NAME, typeOnly: false }]
		if (ts.isExportDeclaration(statement))
			return exportDeclarationEntriesOf({ statement, isTypeLocal })
		if (!hasModifier({ node: statement, kind: ts.SyntaxKind.ExportKeyword })) return []
		const typeOnly = ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)
		return declaredNamesOf(statement).map((name) => ({ name, typeOnly }))
	})
}

/** The entries of one export declaration. */
function exportDeclarationEntriesOf(params: {
	statement: ts.ExportDeclaration
	isTypeLocal: (name: string) => boolean
}): ExportEntry[] {
	const { statement, isTypeLocal } = params
	const clause = statement.exportClause
	const fromModule = statement.moduleSpecifier !== undefined
	if (clause === undefined) return [{ name: EXPORT_STAR_NAME, typeOnly: statement.isTypeOnly }]
	if (ts.isNamespaceExport(clause))
		return [{ name: clause.name.text, typeOnly: statement.isTypeOnly }]
	return clause.elements.map((element) => ({
		name: element.name.text,
		typeOnly:
			statement.isTypeOnly ||
			element.isTypeOnly ||
			(!fromModule && isTypeLocal((element.propertyName ?? element.name).text)),
	}))
}

/** The local names the file declares as values or imports without `type`. */
function valueLocalsOf(source: ts.SourceFile): Set<string> {
	const names = source.statements.flatMap((statement) =>
		isTypeDeclaration(statement) ||
		ts.isImportDeclaration(statement) ||
		ts.isExportDeclaration(statement) ||
		ts.isExportAssignment(statement)
			? []
			: declaredNamesOf(statement),
	)
	const imported = importBindingsOf(source)
		.filter((binding) => !binding.typeOnly && binding.local !== '')
		.map((binding) => binding.local)
	return new Set([...names, ...imported])
}

/** The local names the file declares through an interface or type alias, or imports with `type`. */
function typeLocalsOf(source: ts.SourceFile): Set<string> {
	const names = source.statements.filter(isTypeDeclaration).flatMap(declaredNamesOf)
	const imported = importBindingsOf(source)
		.filter((binding) => binding.typeOnly && binding.local !== '')
		.map((binding) => binding.local)
	return new Set([...names, ...imported])
}

/** Whether the statement is an interface or a type alias. */
function isTypeDeclaration(statement: ts.Statement): boolean {
	return ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)
}

/** Whether the node carries the modifier. */
function hasModifier(params: { node: ts.Node; kind: ts.SyntaxKind }): boolean {
	return (
		ts.canHaveModifiers(params.node) &&
		(ts.getModifiers(params.node) ?? []).some((modifier) => modifier.kind === params.kind)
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

/** Every name the file's import declarations bind, once each. */
function importBindingsOf(source: ts.SourceFile): ImportBinding[] {
	return source.statements.filter(ts.isImportDeclaration).flatMap(function bindingsOf(declaration) {
		const module = ts.isStringLiteral(declaration.moduleSpecifier)
			? declaration.moduleSpecifier.text
			: ''
		const clause = declaration.importClause
		if (clause === undefined)
			return [{ module, imported: SIDE_EFFECT_IMPORT_NAME, local: '', typeOnly: false }]
		const typeOnly = clause.isTypeOnly
		const bindings: ImportBinding[] = []
		if (clause.name)
			bindings.push({ module, imported: DEFAULT_EXPORT_NAME, local: clause.name.text, typeOnly })
		const named = clause.namedBindings
		if (named && ts.isNamespaceImport(named))
			bindings.push({ module, imported: NAMESPACE_IMPORT_NAME, local: named.name.text, typeOnly })
		if (named && ts.isNamedImports(named))
			for (const element of named.elements)
				bindings.push({
					module,
					imported: (element.propertyName ?? element.name).text,
					local: element.name.text,
					typeOnly: typeOnly || element.isTypeOnly,
				})
		return bindings
	})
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
 * The declined files whose read names, in the test file, hold one the base file does not export and the lot's text
 * exports as a value (a lot `export *` or a text that does not parse counts), in `targets` order.
 */
export function targetsLackingReadNames(params: TargetsLackingReadNamesParams): string[] {
	return [...lackingReadNamesOf(params).keys()]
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
	for (const binding of importBindingsOf(source)) {
		if (binding.typeOnly) continue
		const target = targetOf({ file, specifier: binding.module, targets, resolveModule })
		if (target === undefined) continue
		const read = bindingReadsOf({ source, binding, held: baseHolds(target) })
		names.set(target, [...(names.get(target) ?? []), ...read])
	}
	return names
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
	resolveModule?: ModuleResolver
}): string | undefined {
	const { file, specifier, targets, resolveModule } = params
	const resolution = resolveModule?.({ specifier, from: file })
	if (resolution?.kind === 'local') return targets.find((path) => path === resolution.file)
	if (!specifier.startsWith(RELATIVE_SPECIFIER_PREFIX)) return undefined
	const candidates = candidatePathsOf({ file, specifier })
	return targets.find((path) => candidates.includes(path))
}

/**
 * The names read through the namespace binding `local`, one descent that enters neither an import declaration nor an
 * erased type node (a class `extends` and an instantiation expression are run-time reads, an `implements` and an
 * interface `extends` are not).
 */
function namespaceReadsOf(params: { source: ts.SourceFile; local: string }): string[] {
	const names: string[] = []
	function visit(node: ts.Node): void {
		if (ts.isImportDeclaration(node)) return
		if (ts.isExpressionWithTypeArguments(node)) {
			if (isRuntimeExpression(node)) visit(node.expression)
			return
		}
		if (ts.isTypeNode(node)) return
		if (ts.isIdentifier(node) && node.text === params.local) {
			if (!isNameOrDeclaration(node)) names.push(...readNamesAt(node))
			return
		}
		ts.forEachChild(node, visit)
	}
	visit(params.source)
	return names
}

/** Whether an expression with type arguments is read at run time: not an `implements` nor an interface `extends`. */
function isRuntimeExpression(node: ts.ExpressionWithTypeArguments): boolean {
	const { parent } = node
	if (!ts.isHeritageClause(parent)) return true
	return parent.token === ts.SyntaxKind.ExtendsKeyword && !ts.isInterfaceDeclaration(parent.parent)
}

/** The names the reference `node` to a namespace binding reads: a member, an element, destructured names, else `*`. */
function readNamesAt(node: ts.Identifier): string[] {
	const { parent } = node
	if (ts.isPropertyAccessExpression(parent) && parent.expression === node) return [parent.name.text]
	if (ts.isElementAccessExpression(parent) && parent.expression === node) {
		const key = parent.argumentExpression
		return ts.isStringLiteral(key) || ts.isNoSubstitutionTemplateLiteral(key)
			? [key.text]
			: [NAMESPACE_IMPORT_NAME]
	}
	if (ts.isVariableDeclaration(parent) && parent.initializer === node)
		return destructuredNamesOf(parent.name)
	return [NAMESPACE_IMPORT_NAME]
}

/** The top-level property names an object binding pattern reads; `*` for any other name, a rest element or a computed key. */
function destructuredNamesOf(name: ts.BindingName): string[] {
	if (!ts.isObjectBindingPattern(name)) return [NAMESPACE_IMPORT_NAME]
	const keys = name.elements.map((element) => {
		if (element.dotDotDotToken) return undefined
		const key = element.propertyName ?? element.name
		return ts.isIdentifier(key) || ts.isStringLiteral(key) || ts.isNumericLiteral(key)
			? key.text
			: undefined
	})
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
