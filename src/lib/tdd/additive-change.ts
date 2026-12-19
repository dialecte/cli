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
	ImportBinding,
} from './additive-change.types.ts'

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
	const names = source.statements.flatMap((statement): string[] => {
		if (ts.isExportAssignment(statement))
			return [statement.isExportEquals ? 'export=' : DEFAULT_EXPORT_NAME]
		if (ts.isExportDeclaration(statement)) return exportedNamesOf(statement)
		if (!hasModifier({ node: statement, kind: ts.SyntaxKind.ExportKeyword })) return []
		return declaredNamesOf(statement)
	})
	return [...new Set(names)]
}

/** The names an export declaration exposes. */
function exportedNamesOf(statement: ts.ExportDeclaration): string[] {
	const clause = statement.exportClause
	if (clause === undefined) return [EXPORT_STAR_NAME]
	if (ts.isNamespaceExport(clause)) return [clause.name.text]
	return clause.elements.map((element) => element.name.text)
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
 * The names a text imports at run time from each of the target files (direct relative imports only; a type-only
 * import and a namespace or side-effect import name nothing), keyed by target; a target nothing imports is absent.
 */
export function namesImportedFrom(params: {
	file: string
	text: string
	targets: readonly string[]
}): Map<string, string[]> {
	const { file, text, targets } = params
	const names = new Map<string, string[]>()
	for (const binding of importBindingsOf(parseText({ file, text }))) {
		if (
			binding.typeOnly ||
			binding.imported === NAMESPACE_IMPORT_NAME ||
			binding.imported === SIDE_EFFECT_IMPORT_NAME ||
			!binding.module.startsWith(RELATIVE_SPECIFIER_PREFIX)
		)
			continue
		const candidates = candidatePathsOf({ file, specifier: binding.module })
		const target = targets.find((path) => candidates.includes(path))
		if (target !== undefined) names.set(target, [...(names.get(target) ?? []), binding.imported])
	}
	return names
}
