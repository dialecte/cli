import {
	DEFAULT_EXPORT_NAME,
	EXPORT_STAR_NAME,
	SIDE_EFFECT_IMPORT_NAME,
	NAMESPACE_IMPORT_NAME,
} from './additive-change.constants.ts'

import ts from 'typescript'

import type { ExportEntry, ImportBinding } from './additive-change.types.ts'

/** The names a statement declares or exports (an export list: its local and exported names); none for an expression. */
export function declaredNamesOf(statement: ts.Statement): string[] {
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
export function exportsOf(source: ts.SourceFile): string[] {
	return [...new Set(exportEntriesOf(source).map((entry) => entry.name))]
}

/**
 * The names the file exports only as a type, never as a value: an interface or type alias, an `export type` list, an
 * inline `type` specifier, or a local list name declared only through an interface or type alias. A binding imported
 * without `type` and passed on, and a re-export from another module, are value exports.
 */
export function typeOnlyExportsOf(source: ts.SourceFile): string[] {
	const entries = exportEntriesOf(source)
	const values = new Set(entries.filter((entry) => !entry.typeOnly).map((entry) => entry.name))
	return [...new Set(entries.map((entry) => entry.name))].filter((name) => !values.has(name))
}

/**
 * The one exports reader: every exported name in order, with whether that export is erased at run time, and the local
 * name behind a declaration or a local export list.
 */
export function exportEntriesOf(source: ts.SourceFile): ExportEntry[] {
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
		return declaredNamesOf(statement).map((name) => ({ name, typeOnly, local: name }))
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
	return clause.elements.map((element) => {
		const local = (element.propertyName ?? element.name).text
		return {
			name: element.name.text,
			typeOnly: statement.isTypeOnly || element.isTypeOnly || (!fromModule && isTypeLocal(local)),
			...(!fromModule && { local }),
		}
	})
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

/** Every name the file's import declarations bind, once each. */
export function importBindingsOf(source: ts.SourceFile): ImportBinding[] {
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
