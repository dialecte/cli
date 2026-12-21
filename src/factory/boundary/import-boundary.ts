import { readdirSync, readFileSync } from 'node:fs'
import { extname, join, posix } from 'node:path'

import {
	FACTORY_FOLDER,
	FACTORY_IMPORT_MESSAGE,
	NEVER_SHAPES,
	SOURCE_EXTENSIONS,
} from './import-boundary.constants.ts'

import type { OxlintOverride } from 'oxlint'

/**
 * One override per depth of `src/factory` that holds a source file, refusing every import that leaves the factory:
 * the never-shapes and the package's own name first (a later re-admission cannot lift them), then every parent
 * import except the factory itself and the `pending` modules (package paths, as `src/lib/a.ts` or `test/b.ts`).
 * A missing factory folder or package manifest is not caught: the error stops the lint run.
 */
export function factoryImportOverrides(params: {
	packageRoot: string
	pending: readonly string[]
}): OxlintOverride[] {
	const ownName = ownNameOf(params.packageRoot)
	return sourceDepthsOf(params.packageRoot).map((depth) => ({
		files: [filesGlobOf(depth)],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					patterns: [
						{
							regex: `${NEVER_SHAPES}|^${escapedForRegex(ownName)}(/|$)`,
							message: FACTORY_IMPORT_MESSAGE,
						},
						{
							group: groupOf({ depth, pending: params.pending }),
							message: FACTORY_IMPORT_MESSAGE,
						},
					],
				},
			],
		},
	}))
}

/** The package's own name, from its manifest. */
function ownNameOf(packageRoot: string): string {
	const manifest = join(packageRoot, 'package.json')
	const parsed = JSON.parse(readFileSync(manifest, 'utf8')) as { name?: unknown }
	if (typeof parsed.name !== 'string' || parsed.name === '') {
		throw new Error(`${manifest} has no name: the boundary refuses a package's own name`)
	}
	return parsed.name
}

/** The depths below `src/factory` (a file directly in it is depth 1) that hold a source file, ascending. */
function sourceDepthsOf(packageRoot: string): number[] {
	const factoryRoot = join(packageRoot, FACTORY_FOLDER)
	const depths = new Set<number>()
	const entries = readdirSync(factoryRoot, { recursive: true, withFileTypes: true })
	for (const entry of entries) {
		if (!entry.isFile() || !SOURCE_EXTENSIONS.includes(extname(entry.name).slice(1))) continue
		const relativeFile = join(entry.parentPath, entry.name).slice(factoryRoot.length + 1)
		depths.add(relativeFile.split(/[\\/]/).length)
	}
	return [...depths].sort((first, second) => first - second)
}

/** The `files` glob of one depth: any source file exactly that deep. */
function filesGlobOf(depth: number): string {
	return `${FACTORY_FOLDER}/${'*/'.repeat(depth - 1)}*.{${SOURCE_EXTENSIONS.join(',')}}`
}

/** The group of one depth: every parent import, except the factory and the pending modules. */
function groupOf(params: { depth: number; pending: readonly string[] }): string[] {
	const up = '../'.repeat(params.depth)
	return [
		`${up}**`,
		`!${up}${posix.relative('src', FACTORY_FOLDER)}/**`,
		...params.pending.map((path) => `!${up}${posix.relative('src', path)}`),
	]
}

/** The text with the characters a regular expression reads as syntax escaped. */
function escapedForRegex(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
