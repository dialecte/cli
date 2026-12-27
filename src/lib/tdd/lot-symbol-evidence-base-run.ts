import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { lotSymbolEvidenceOf, targetsOf } from './lot-symbol-evidence.ts'
import { createModuleResolver } from './module-resolver.ts'
import { isProductionPath, readSyncOutputs } from './tdd-files.ts'
import { LOT_SYMBOL_KINDS, SOURCE_FILE_PATTERN } from './tdd.constants.ts'

import type { BaseOverlay } from './base-red.types.ts'
import type {
	LotSymbolEvidence,
	SharedEvidenceInputs,
	TextFile,
} from './lot-symbol-evidence.types.ts'
import type { PackageDeclaration } from './package-declaration.types.ts'
import type { CaseFailure } from './tdd.types.ts'
import type { TestCodePresence } from './test-code-presence.types.ts'

/**
 * The reader of the symbols the lot adds for one base run: asks `lotSymbolEvidenceOf` once per root text (cached),
 * with the test file (or the text of it one case reaches, given) as the only root, its test-code dependencies (read from the base copy after the overlay) and the
 * overlaid files as the pool the walk may reach through a value edge, and the lot's own production predicate. The
 * targets and the resolver are computed once, on the first ask; base and lot texts are read once each.
 */
export function createBaseRunEvidenceReader(params: {
	root: string
	/** The base copy folder, after the overlay is laid. */
	folder: string
	presence: TestCodePresence
	declaration: PackageDeclaration
	overlay: BaseOverlay
	/** The test code a test file reaches, whatever the walk loads. Default: the file alone. */
	dependenciesOf?: (file: string) => readonly string[]
}): (file: string, text?: string) => LotSymbolEvidence | undefined {
	const { root, folder, presence, declaration, overlay } = params
	const cache = new Map<string, LotSymbolEvidence | undefined>()
	const baseTexts = new Map<string, string | undefined>()
	const lotTexts = new Map<string, string>()
	let shared: SharedEvidenceInputs | undefined
	function sharedInputs(): SharedEvidenceInputs {
		if (shared) return shared
		const syncOutputs = readSyncOutputs(root)
		shared = {
			targets: targetsOf({
				paths: presence.paths,
				isProduction: (path) => isProductionPath({ root, file: path, declaration, syncOutputs }),
				overlay,
			}),
			resolveModule: createModuleResolver({ root }),
		}
		return shared
	}
	function baseTextOf(path: string): string | undefined {
		if (!baseTexts.has(path)) {
			baseTexts.set(
				path,
				existsSync(join(folder, path)) ? readFileSync(join(folder, path), 'utf8') : undefined,
			)
		}
		return baseTexts.get(path)
	}
	function lotTextOf(path: string): string {
		let text = lotTexts.get(path)
		if (text === undefined) {
			text = readFileSync(join(root, path), 'utf8')
			lotTexts.set(path, text)
		}
		return text
	}
	function textIn(params: {
		path: string
		read: (path: string) => string | undefined
	}): TextFile[] {
		const { path, read } = params
		const text = read(path)
		return text === undefined ? [] : [{ path, text }]
	}
	return function evidenceOf(file, text) {
		const key = JSON.stringify([file, text])
		if (cache.has(key)) return cache.get(key)
		const evidence = readEvidenceOf({ file, text })
		cache.set(key, evidence)
		return evidence
	}
	/** The evidence of one root; undefined when there is none or a read fails (the base refusal then stands). */
	function readEvidenceOf(rootText: {
		file: string
		text: string | undefined
	}): LotSymbolEvidence | undefined {
		const { file, text } = rootText
		try {
			const { targets, resolveModule } = sharedInputs()
			const dependencies = (params.dependenciesOf?.(file) ?? []).filter((path) =>
				SOURCE_FILE_PATTERN.test(path),
			)
			return lotSymbolEvidenceOf({
				files:
					text === undefined ? textIn({ path: file, read: baseTextOf }) : [{ path: file, text }],
				overlaid: [
					...dependencies.flatMap((path) => textIn({ path, read: baseTextOf })),
					...(overlay.overlaid ?? []).flatMap((path) =>
						textIn({
							path,
							read: (candidate) =>
								existsSync(join(root, candidate)) ? lotTextOf(candidate) : undefined,
						}),
					),
				],
				targets,
				resolveModule,
				baseTextOf,
				lotTextOf,
			})
		} catch {
			return undefined
		}
	}
}

/**
 * Whether the evidence explains a test file that fails to load on the base: a module the lot adds is missing (the
 * failure carries the missing-input code and the evidence holds an entirely new target), or a new name of a modified
 * target fails with a kind a missing name explains, other than a plain error (the file's own module-scope throw).
 */
export function explainsLoadFailure(params: {
	failure: CaseFailure
	evidence: LotSymbolEvidence | undefined
}): boolean {
	const { failure, evidence } = params
	if (!evidence) return false
	if (failure.missingInput && evidence.some((entry) => entry.entirelyNew)) return true
	return (
		failure.kind !== 'error' &&
		LOT_SYMBOL_KINDS.includes(failure.kind) &&
		evidence.some((entry) => !entry.entirelyNew)
	)
}
