import { lotSymbolEvidenceOf } from '../src/lib/tdd/lot-symbol-evidence.ts'

import type { LotSymbolEvidence } from '../src/lib/tdd/lot-symbol-evidence.types.ts'
import type { ModuleResolver } from '../src/lib/tdd/tdd.types.ts'
import type { EvidenceCase } from './lot-symbol-evidence-fixtures.types.ts'

/** A resolver that knows only the given aliases. */
export function resolverOf(aliases: Record<string, string>): ModuleResolver {
	function resolve(params: { specifier: string }) {
		const file = aliases[params.specifier]
		return file === undefined ? { kind: 'unresolved' as const } : { kind: 'local' as const, file }
	}
	return Object.assign(resolve, {
		resolveGlob: () => undefined,
		setupFiles: [],
		globalSetupFiles: [],
		unreadableSetup: [],
	})
}

/** The evidence of one whole fixture. */
export function evidenceOfCase(fixture: EvidenceCase): LotSymbolEvidence | undefined {
	const { files, overlaid = {}, targets, base = {}, lot, aliases = {} } = fixture
	return lotSymbolEvidenceOf({
		files: Object.entries(files).map(([path, text]) => ({ path, text })),
		overlaid: Object.entries(overlaid).map(([path, text]) => ({ path, text })),
		targets,
		resolveModule: resolverOf(aliases),
		baseTextOf: (path) => base[path],
		lotTextOf: (path) => lot[path] ?? '',
	})
}

/** A text of the lines, each a statement. */
export function textOf(...lines: string[]): string {
	return [...lines, ''].join('\n')
}
