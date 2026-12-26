/** The shapes of the objects and enums a module exports, read through the syntax tree. */
import { pathOf, writtenRootsAt } from '../rules/mutations.ts'
import { unwrapped } from '../rules/syntax-nodes.ts'
import { exportEntriesOf } from './additive-change-exports.ts'
import { OBJECT_WRITER_CALLS } from './additive-change.constants.ts'

import ts from 'typescript'

import type { ExportShape, ShapeEntry } from './export-shape.types.ts'

/**
 * The shape of each exported value name whose initializer is an object literal, or that is an enum (its declarations
 * merged). A local export list is followed; a re-export from another module is not. A name without a shape is absent.
 * An object its module changes, or hands to a call that adds members, is open.
 */
export function exportShapesOf(source: ts.SourceFile): Map<string, ExportShape> {
	const locals = localShapesOf(source)
	const written = writtenRootsOf(source)
	const shapes = new Map<string, ExportShape>()
	for (const { name, local } of exportEntriesOf(source)) {
		const shape = local === undefined ? undefined : locals.get(local)
		if (local !== undefined && shape)
			shapes.set(name, { ...shape, open: shape.open || written.has(local) })
	}
	return shapes
}

/** The text of a name written as such; undefined for a computed or private one, and for a pattern. */
export function staticNameOf(name: ts.PropertyName | ts.BindingName): string | undefined {
	return ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)
		? name.text
		: undefined
}

/** The shapes of the module's own top-level object constants and enums, by local name. */
function localShapesOf(source: ts.SourceFile): Map<string, ExportShape> {
	const shapes = new Map<string, ExportShape>()
	for (const statement of source.statements) {
		if (ts.isVariableStatement(statement)) {
			for (const { name, initializer } of statement.declarationList.declarations) {
				if (!ts.isIdentifier(name) || !initializer) continue
				const shape = literalShapeOf(initializer)
				if (shape) shapes.set(name.text, shape)
			}
		} else if (ts.isEnumDeclaration(statement)) {
			const name = statement.name.text
			const earlier = shapes.get(name)
			const shape = shapeOf(statement.members.map((member) => ({ key: staticNameOf(member.name) })))
			shapes.set(name, {
				members: new Map([...(earlier?.members ?? []), ...shape.members]),
				open: shape.open || (earlier?.open ?? false),
			})
		}
	}
	return shapes
}

/** The shape of an object literal, nested literals included; undefined for any other expression. */
function literalShapeOf(expression: ts.Expression): ExportShape | undefined {
	const value = unwrapped(expression)
	if (!ts.isObjectLiteralExpression(value)) return undefined
	return shapeOf(
		value.properties.map((property) => ({
			key: property.name && staticNameOf(property.name),
			shape: ts.isPropertyAssignment(property) ? literalShapeOf(property.initializer) : undefined,
		})),
	)
}

/** The members by their static keys; open when an entry has none (a spread, a computed name). */
function shapeOf(entries: readonly ShapeEntry[]): ExportShape {
	return {
		members: new Map(
			entries.flatMap(({ key, shape }) => (key === undefined ? [] : [[key, shape] as const])),
		),
		open: entries.some((entry) => entry.key === undefined),
	}
}

/**
 * The names at the root of what the module assigns, changes or hands first to a call that adds members, with the
 * namespaces it declares (one merged with an enum adds members to it).
 */
function writtenRootsOf(source: ts.SourceFile): Set<string> {
	const roots = new Set<string>()
	function visit(node: ts.Node): void {
		for (const root of writtenRootsAt(node)) roots.add(root)
		if (
			ts.isCallExpression(node) &&
			OBJECT_WRITER_CALLS.includes(node.expression.getText(source))
		) {
			const [target] = node.arguments
			const path = target && pathOf(target)
			if (path) roots.add(path.root)
		}
		if (ts.isModuleDeclaration(node) && ts.isIdentifier(node.name)) roots.add(node.name.text)
		ts.forEachChild(node, visit)
	}
	visit(source)
	return roots
}
