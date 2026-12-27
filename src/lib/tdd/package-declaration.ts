/** What a package declares, read at the lot's base. */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, posix } from 'node:path'

import { apiJsonFilesOf, isSkillPagePath } from '../api/api-json-files.ts'
import { DIALECTE_JSON_FILE, INFERRED_TOOLS } from '../gate/step-source.constants.ts'
import { probeFileAtRef, readFilesAtRevision, readGit, readHeadOrNone } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { NO_MANIFEST, PACKAGE_MANIFEST_FILE } from '../package-json.constants.ts'
import {
	manifestOfText,
	manifestRefusalOf,
	readManifest,
	readPackageJson,
} from '../package-json.ts'
import { listRepositoryPaths } from '../skills/package-facts.ts'
import { SKILLS_FOLDER } from '../skills/skill-file.constants.ts'
import {
	BUILD_CONFIG_FILE,
	DECLARATION_TEXTS,
	FILE_EXTENSION_PATTERN,
	NAMED_KIND_PATTERN,
	UNREAD_EXTENDS_CODES,
} from './package-declaration.constants.ts'
import { resolveTddBase, shortCommitOf } from './tdd-base.ts'

import ts from 'typescript'

import type { PackageJson } from '../package-json.types.ts'
import type {
	BuildConfigSource,
	ConfigReader,
	LeftOutKinds,
	LeftOutRead,
	PackageDeclaration,
	PackageDeclarationRead,
	WorkTree,
	WorkTreeRead,
} from './package-declaration.types.ts'

type Page = { file: string; markdown: string }

/**
 * The declaration of the package at `root` (the package's root, which the paths it gives start from); `ref`
 * (`--base <ref>`) stands in only when the lot base cannot be resolved.
 */
export function readPackageDeclaration(params: {
	root: string
	ref?: string
}): PackageDeclarationRead {
	const { root, ref } = params
	const work = readWorkTree(root)
	if ('unread' in work) return work
	const { packageJson } = work
	if (readHeadOrNone(root) === undefined) return workTreeReadOf({ root, work })
	const lotBase = resolveTddBase({ root, packageJson })
	const base =
		'failure' in lotBase && ref !== undefined ? resolveTddBase({ root, packageJson, ref }) : lotBase
	if ('failure' in base) {
		const { failure } = base
		const text =
			ref === undefined
				? fillMessage({ template: DECLARATION_TEXTS.baseUnresolved, values: { failure } })
				: failure
		return { unread: { text } }
	}
	return declarationAtCommit({ root, commit: base.commit, work })
}

/** The declaration of the package at `root` (the package's root) as `commit` holds it. */
export function packageDeclarationAt(params: {
	root: string
	commit: string
}): PackageDeclarationRead {
	const work = readWorkTree(params.root)
	if ('unread' in work) return work
	return declarationAtCommit({ ...params, work })
}

/** What a manifest itself declares, with no skill page read. */
export function declarationOfManifest(packageJson: PackageJson): PackageDeclaration {
	return declarationOf({ packageJson, pages: [] })
}

function declarationOf(params: {
	packageJson: PackageJson
	pages: readonly Page[]
	leftOut?: LeftOutKinds
}): PackageDeclaration {
	const { dialecte } = params.packageJson
	return {
		...(params.leftOut && { leftOut: params.leftOut }),
		productionFolders: dialecte?.tdd?.production ?? [],
		generatedDocs: [...(dialecte?.generatedDocs ?? []), ...apiJsonFilesOf(params)],
	}
}

/** The worktree's manifest and build config, which must always read. */
function readWorkTree(root: string): WorkTreeRead {
	const read = readManifest({ root })
	if ('unread' in read) return { unread: { text: manifestRefusalOf(read) } }
	const build = readLeftOutKinds({ root, readFile: readDiskFile })
	if ('unread' in build) {
		const values = { file: BUILD_CONFIG_FILE, why: build.unread.why }
		return {
			unread: { text: fillMessage({ template: DECLARATION_TEXTS.configUnread, values }) },
		}
	}
	// without a package.json the gate's step source declares
	const packageJson = read.origin === 'package.json' ? read.manifest : readPackageJson(root)
	return { packageJson, ...build }
}

/** The worktree's declaration, its skill pages read from disk. */
function workTreeReadOf(params: { root: string; work: WorkTree }): {
	declaration: PackageDeclaration
} {
	const { root, work } = params
	return { declaration: declarationOf({ ...work, pages: readWorkTreePages(root) }) }
}

/**
 * The declaration at `commit`, nothing declared for a package the commit holds without a package.json; the worktree's
 * when the commit holds no such package or its manifest or build config does not read.
 */
function declarationAtCommit(params: {
	root: string
	commit: string
	work: WorkTree
}): PackageDeclarationRead {
	const { root, commit, work } = params
	const probe = probeFileAtRef({ root, ref: commit, path: PACKAGE_MANIFEST_FILE })
	if ('no' in probe) {
		if (!holdsStepSourceAt({ root, commit })) return workTreeReadOf({ root, work })
		return readingAtCommit({ ...params, packageJson: NO_MANIFEST })
	}
	if ('failed' in probe) return unreadBaseOf({ ...params, why: probe.read })
	const path = `${shortCommitOf({ root, commit })}:${PACKAGE_MANIFEST_FILE}`
	const atCommit = manifestOfText({ text: probe.yes, path })
	if ('unread' in atCommit) return unreadBaseOf({ ...params, why: atCommit.unread.text })
	return readingAtCommit({ ...params, packageJson: atCommit.manifest })
}

/** The declaration of `packageJson` with the build config and the skill pages `commit` holds. */
function readingAtCommit(params: {
	root: string
	commit: string
	work: WorkTree
	/** The commit's manifest. */
	packageJson: PackageJson
}): PackageDeclarationRead {
	const { root, commit, packageJson } = params
	let failedRead: string | undefined
	const readFile = commitReaderOf({
		root,
		commit,
		onFailed: (read) => {
			failedRead ??= read
		},
	})
	const build = readLeftOutKinds({ root, readFile })
	// a file git could not read is no missing file: its kinds would drop out in silence
	if (failedRead !== undefined) return unreadBaseOf({ ...params, why: failedRead })
	if ('unread' in build) {
		const values = { file: BUILD_CONFIG_FILE, why: build.unread.why }
		const why = fillMessage({ template: DECLARATION_TEXTS.configWhy, values })
		return unreadBaseOf({ ...params, why })
	}
	const pages = readPagesAt({ root, commit })
	return { declaration: declarationOf({ packageJson, pages, ...build }) }
}

function readDiskFile(path: string): string | undefined {
	return existsSync(path) && statSync(path).isFile() ? readFileSync(path, 'utf8') : undefined
}

/**
 * Reads the files of the repository as `commit` holds them; `node_modules` and what lies outside the repository are
 * read from disk. A read git fails answers undefined and is told to `onFailed`.
 */
function commitReaderOf(params: {
	root: string
	commit: string
	onFailed: (read: string) => void
}): ConfigReader {
	const { root, commit, onFailed } = params
	const prefix = readGit({ root, args: ['rev-parse', '--show-prefix'] }).trim()
	return function readAtCommit(path) {
		const fromRoot = posix.relative(root, path)
		const [first, ...rest] = posix.join(prefix, fromRoot).split('/')
		if (first === '..' || [first, ...rest].includes('node_modules')) return readDiskFile(path)
		const probe = probeFileAtRef({ root, ref: commit, path: fromRoot })
		if ('failed' in probe) onFailed(probe.read)
		return 'yes' in probe ? probe.yes : undefined
	}
}

/**
 * The kinds of file the build config of the package at `root` leaves out by name, read by TypeScript's own parser
 * through `readFile`. Unread: a syntax error, or an `extends` that cannot be read while the config has no `exclude` or
 * no `include` of its own; any other complaint of TypeScript is no fault.
 */
function readLeftOutKinds(params: { root: string; readFile: ConfigReader }): LeftOutRead {
	const { root, readFile } = params
	const name = posix.join(root, BUILD_CONFIG_FILE)
	const text = readFile(name)
	if (text === undefined) return {}
	let syntaxError: string | undefined
	/** `readFile`, noting the first config that does not parse. */
	function readConfig(path: string): string | undefined {
		const found = readFile(path)
		if (found === undefined) return undefined
		const { error } = ts.parseConfigFileTextToJson(path, found)
		if (error !== undefined) syntaxError ??= `${posix.relative(root, path)}: ${messageOf(error)}`
		return found
	}
	const own = ts.parseConfigFileTextToJson(name, text)
	if (own.error !== undefined) return { unread: { why: messageOf(own.error) } }
	const source: BuildConfigSource = ts.parseJsonText(name, text)
	const host: ts.ParseConfigHost = {
		useCaseSensitiveFileNames: true,
		readDirectory: () => [],
		fileExists: (path) => readFile(path) !== undefined,
		readFile: readConfig,
	}
	const parsed = ts.parseJsonSourceFileConfigFileContent(source, host, root, undefined, name)
	if (syntaxError !== undefined) return { unread: { why: syntaxError } }
	const unreadExtends = parsed.errors.find((error) => UNREAD_EXTENDS_CODES.includes(error.code))
	const inherits = own.config?.include === undefined || own.config?.exclude === undefined
	if (unreadExtends !== undefined && inherits) return { unread: { why: messageOf(unreadExtends) } }
	const specs = source.configFileSpecs
	/** The pattern relative to the package's folder. */
	function fromRoot(spec: string): string {
		return posix.isAbsolute(spec) ? posix.relative(root, spec) : posix.normalize(spec)
	}
	const exclude = (specs?.validatedExcludeSpecs ?? []).map(fromRoot).filter(namesKind)
	if (exclude.length === 0) return {}
	const include = (specs?.validatedIncludeSpecs ?? []).map(fromRoot)
	return { leftOut: { folder: root, include, exclude } }
}

function messageOf(diagnostic: ts.Diagnostic): string {
	return ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ')
}

/** True for a pattern whose last segment names a kind of file, as `*.fixtures.ts` does and `*.d.ts` does not. */
function namesKind(pattern: string): boolean {
	const last = pattern.split('/').at(-1) ?? ''
	return NAMED_KIND_PATTERN.test(last.replace(FILE_EXTENSION_PATTERN, ''))
}

/**
 * The commit holds what the gate reads a package without package.json from (`readStepSource`): a `dialecte.json`,
 * which declares a gate only, or the files of an inferred tool.
 */
function holdsStepSourceAt(params: { root: string; commit: string }): boolean {
	const { root, commit } = params
	function holds(path: string): boolean {
		return 'yes' in probeFileAtRef({ root, ref: commit, path })
	}
	return holds(DIALECTE_JSON_FILE) || INFERRED_TOOLS.some((tool) => tool.files.every(holds))
}

/** The worktree's declaration with the line saying why the base's does not count. */
function unreadBaseOf(params: {
	root: string
	commit: string
	work: WorkTree
	why: string
}): PackageDeclarationRead {
	const { root, commit, why } = params
	const values = { commit: shortOrFullOf({ root, commit }), why }
	return {
		...workTreeReadOf(params),
		note: fillMessage({ template: DECLARATION_TEXTS.baseUnread, values }),
	}
}

/** The short id of `commit`; the id as given when git cannot read it. */
function shortOrFullOf(params: { root: string; commit: string }): string {
	try {
		return shortCommitOf(params)
	} catch {
		return params.commit
	}
}

function readWorkTreePages(root: string): Page[] {
	const folder = join(root, SKILLS_FOLDER)
	if (!existsSync(folder)) return []
	return listRepositoryPaths(folder)
		.map((path) => `${SKILLS_FOLDER}/${path}`)
		.filter(isSkillPagePath)
		.map((file) => ({ file, markdown: readFileSync(join(root, file), 'utf8') }))
}

function readPagesAt(params: { root: string; commit: string }): Page[] {
	const { root, commit } = params
	const listing = readGit({
		root,
		args: ['ls-tree', '-r', '-z', '--name-only', commit, '--', SKILLS_FOLDER],
	})
	const files = listing.split('\0').filter(isSkillPagePath)
	const texts = readFilesAtRevision({ root, revision: commit, files })
	return files.map((file) => ({ file, markdown: texts.get(file) ?? '' }))
}
