/**
 * The crossing scan of the factory boundary: every module a source file under `src/factory` reaches outside it, read
 * from the text through every import channel (TypeScript's pre-processing of the four specifier lists, and the string
 * argument of the `vi` module calls), compared with the list of modules allowed to be reached.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { dirname, extname, join, posix, relative, sep } from 'node:path'

import {
	DISALLOWED_SPECIFIER_CHARACTER,
	FACTORY_FOLDER,
	SOURCE_EXTENSIONS,
} from '../import-boundary.constants.ts'
import { SAMPLE_FILE, SCAN_SAMPLES, VI_MODULE_CALLS } from './crossing-scan.constants.ts'

import ts from 'typescript'

import type {
	Classification,
	CrossingReport,
	ScanManifest,
	SpecifierRead,
} from './crossing-scan.types.ts'

/** The scan of the package's factory folder against the `pending` list, and of the samples against their classes. */
export function crossingReportOf(params: {
	packageRoot: string
	pending: readonly string[]
}): CrossingReport {
	const manifest = manifestOf(params.packageRoot)
	const reached = new Set<string>()
	for (const file of factoryFilesOf(params.packageRoot)) {
		const text = readFileSync(join(params.packageRoot, file), 'utf8')
		for (const read of specifiersOf(text)) {
			const classification = classify({ read, file, manifest })
			if (classification.kind === 'crossing') reached.add(classification.target)
		}
	}
	return {
		unlisted: [...reached].filter((target) => !params.pending.includes(target)).sort(),
		stale: params.pending.filter((entry) => !reached.has(entry)).sort(),
		scannerMisses: sampleMissesOf(manifest),
	}
}

/** The package facts: its own name and every package it declares. */
function manifestOf(packageRoot: string): ScanManifest {
	const parsed = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8')) as {
		name: string
		dependencies?: Record<string, string>
		devDependencies?: Record<string, string>
		peerDependencies?: Record<string, string>
		optionalDependencies?: Record<string, string>
	}
	const declared = new Set([
		...Object.keys(parsed.dependencies ?? {}),
		...Object.keys(parsed.devDependencies ?? {}),
		...Object.keys(parsed.peerDependencies ?? {}),
		...Object.keys(parsed.optionalDependencies ?? {}),
	])
	return { name: parsed.name, declared }
}

/** Every source file under the factory folder, as a package path with `/`. */
function factoryFilesOf(packageRoot: string): string[] {
	return readdirSync(join(packageRoot, FACTORY_FOLDER), { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile() && SOURCE_EXTENSIONS.includes(extname(entry.name).slice(1)))
		.map((entry) =>
			relative(packageRoot, join(entry.parentPath, entry.name)).split(sep).join(posix.sep),
		)
}

/** Every specifier of a source text, once: the four pre-processed lists and the `vi` module calls. */
function specifiersOf(text: string): SpecifierRead[] {
	const processed = ts.preProcessFile(text, true, true)
	const reads: SpecifierRead[] = [
		...processed.importedFiles.map((file) => ({ specifier: file.fileName, typesReference: false })),
		...(processed.ambientExternalModules ?? []).map((name) => ({
			specifier: name,
			typesReference: false,
		})),
		...processed.referencedFiles.map((file) => ({
			specifier: file.fileName,
			typesReference: false,
		})),
		...processed.typeReferenceDirectives.map((file) => ({
			specifier: file.fileName,
			typesReference: true,
		})),
		...viSpecifiersOf(text).map((specifier) => ({ specifier, typesReference: false })),
	]
	const seen = new Set<string>()
	return reads.filter((read) => {
		const key = `${read.typesReference}:${read.specifier}`
		if (seen.has(key)) return false
		seen.add(key)
		return true
	})
}

/** The first string argument of each `vi` module call of the text. */
function viSpecifiersOf(text: string): string[] {
	const source = ts.createSourceFile('scan.ts', text, ts.ScriptTarget.Latest, true)
	const found: string[] = []
	function visit(node: ts.Node): void {
		if (isViModuleCall(node)) {
			const [first] = node.arguments
			if (first !== undefined && ts.isStringLiteralLike(first)) found.push(first.text)
		}
		ts.forEachChild(node, visit)
	}
	visit(source)
	return found
}

/**
 * Whether the node is `vi.<name>(…)` for a name of the module calls.
 * dialecte-allow duplicate-read: the tdd engine's reader of module mock calls (`lib/tdd/test-source.ts`) is a module of the
 * cli outside the factory: importing it here would add a crossing to the list this scan pins.
 */
function isViModuleCall(node: ts.Node): node is ts.CallExpression {
	return (
		ts.isCallExpression(node) &&
		ts.isPropertyAccessExpression(node.expression) &&
		ts.isIdentifier(node.expression.expression) &&
		node.expression.expression.text === 'vi' &&
		VI_MODULE_CALLS.includes(node.expression.name.text)
	)
}

/** What one specifier of the file is to the boundary. */
function classify(params: {
	read: SpecifierRead
	file: string
	manifest: ScanManifest
}): Classification {
	const { specifier } = params.read
	if (isBuiltin(specifier)) return { kind: 'allowed' }
	if (new RegExp(DISALLOWED_SPECIFIER_CHARACTER).test(specifier) || specifier.includes(':')) {
		return { kind: 'crossing', target: specifier }
	}
	if (specifier.startsWith('/')) return { kind: 'crossing', target: specifier }
	if (specifier.startsWith('.')) {
		const target = posix.normalize(posix.join(dirname(params.file), specifier))
		return target.startsWith(`${FACTORY_FOLDER}/`)
			? { kind: 'internal' }
			: { kind: 'crossing', target }
	}
	const packageName = specifier.startsWith('@')
		? specifier.split('/').slice(0, 2).join('/')
		: specifier.split('/')[0]
	if (packageName === params.manifest.name) return { kind: 'crossing', target: specifier }
	const declared =
		params.manifest.declared.has(packageName) ||
		(params.read.typesReference && params.manifest.declared.has(`@types/${packageName}`))
	return declared ? { kind: 'allowed' } : { kind: 'crossing', target: specifier }
}

/** The channels of the samples the extraction reads wrongly. */
function sampleMissesOf(manifest: ScanManifest): string[] {
	return SCAN_SAMPLES.filter((sample) => {
		const classes = specifiersOf(sample.text).map((read) =>
			classify({ read, file: SAMPLE_FILE, manifest }),
		)
		return JSON.stringify(classes) !== JSON.stringify([sample.expected])
	}).map((sample) => sample.channel)
}
