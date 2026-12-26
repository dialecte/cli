import { lackingReadKeysOf, lackingReadNamesOf, targetOf } from './additive-change.ts'
import { SOURCE_FILE_PATTERN } from './tdd.constants.ts'
import { moduleSpecifiers } from './test-source.ts'

import type {
	LotSymbolEvidence,
	LotSymbolEvidenceParams,
	TargetsOfParams,
	TextFile,
} from './lot-symbol-evidence.types.ts'

/**
 * The names and keys the lot adds that a test file and its dependencies read, per reading file and target; undefined
 * when there are none. The roots are `files`; a file of the `overlaid` pool is read only when a value import, an
 * `export ... from`, a dynamic `import()` or a `require` of a file already read reaches it (never `import type`,
 * `export type ... from` or `vi.mock`). Only source files are parsed.
 */
export function lotSymbolEvidenceOf(
	params: LotSymbolEvidenceParams,
): LotSymbolEvidence | undefined {
	const { targets, resolveModule, baseTextOf, lotTextOf } = params
	const evidence = readFilesOf(params)
		.filter((read) => SOURCE_FILE_PATTERN.test(read.path))
		.flatMap((read) => {
			const lacking = {
				file: read.path,
				text: read.text,
				targets,
				baseTextOf,
				lotTextOf,
				resolveModule,
			}
			const names = lackingReadNamesOf(lacking)
			const keys = lackingReadKeysOf(lacking)
			return [...new Set([...names.keys(), ...keys.keys()])].map((target) => {
				const targetKeys = keys.get(target)
				return {
					file: read.path,
					target,
					names: names.get(target) ?? [],
					...(targetKeys && { keys: targetKeys }),
					entirelyNew: baseTextOf(target) === undefined,
				}
			})
		})
		.sort(
			(left, right) => compareText(left.file, right.file) || compareText(left.target, right.target),
		)
	return evidence.length > 0 ? evidence : undefined
}

/** The roots and every pool file reachable from them through a value import, export-from, dynamic `import()` or `require`. */
function readFilesOf(params: LotSymbolEvidenceParams): TextFile[] {
	const { files, overlaid, resolveModule } = params
	const overlaidPaths = overlaid.map((file) => file.path)
	const reached = new Set<string>()
	const read: TextFile[] = [...files]
	for (const current of read) {
		if (!SOURCE_FILE_PATTERN.test(current.path)) continue
		for (const specifier of moduleSpecifiers({
			file: current.path,
			text: current.text,
			valuesOnly: true,
		})) {
			const path = targetOf({
				file: current.path,
				specifier,
				targets: overlaidPaths,
				resolveModule,
			})
			const next = overlaid.find((file) => file.path === path)
			if (next === undefined || reached.has(next.path)) continue
			reached.add(next.path)
			read.push(next)
		}
	}
	return read
}

/** Code-unit order, independent of the locale. */
function compareText(left: string, right: string): number {
	return left < right ? -1 : left > right ? 1 : 0
}

/** The production source files (SOURCE_FILE_PATTERN) the lot adds, renames to or modifies, minus the overlaid ones. */
export function targetsOf(params: TargetsOfParams): string[] {
	const { paths, isProduction, overlay } = params
	const excluded = new Set(overlay.overlaid)
	return [...paths]
		.filter(
			([path, change]) =>
				change.state !== 'deleted' &&
				SOURCE_FILE_PATTERN.test(path) &&
				isProduction(path) &&
				!excluded.has(path),
		)
		.map(([path]) => path)
}
