/** What a package declares, read at the lot's base. */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, posix } from 'node:path'

import { apiJsonFilesOf, isSkillPagePath } from '../api/api-json-files.ts'
import { DIALECTE_JSON_FILE, INFERRED_TOOLS } from '../gate/step-source.constants.ts'
import { probeFileAtRef, probeGit, readFilesAtRevision } from '../git.ts'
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
	NO_REPOSITORY_PATTERN,
	UNREAD_EXTENDS_CODES,
} from './package-declaration.constants.ts'
import { resolveTddBase, shortCommitOf } from './tdd-base.ts'

import ts from 'typescript'

import type { GitProbe } from '../git-probe.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type {
	BuildConfigSource,
	ConfigReader,
	LeftOutKinds,
	LeftOutRead,
	PackageDeclaration,
	PackageDeclarationRead,
	UnreadFile,
	WorkTree,
	WorkTreeRead,
} from './package-declaration.types.ts'
import type { TddBase } from './tdd.types.ts'

type Page = { file: string; markdown: string }

/**
 * The declaration of the package at `root` (the package's root, which the paths it gives start from); `ref`
 * (`--base <ref>`) stands in only when the lot base cannot be resolved.
 */
export function readPackageDeclaration(params: {
	root: string
	ref?: string
	/** The base the caller already resolved: the lot base it is read at, resolved no second time; a `flag` one is not. */
	base?: TddBase
}): PackageDeclarationRead {
	const { root, ref } = params
	const work = readWorkTree(root)
	if ('unread' in work) return work
	const { packageJson } = work
	const head = probeHeadCommit(root)
	if ('failed' in head) return gitUnreadOf({ what: DECLARATION_TEXTS.headCommit, why: head.read })
	if ('no' in head) return workTreeReadOf({ root, work })
	const lotBase =
		params.base && params.base.kind !== 'flag' ? params.base : resolveTddBase({ root, packageJson })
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

/** The commit HEAD names; `no` for an unborn HEAD and a folder outside git. */
function probeHeadCommit(root: string): GitProbe<string> {
	const args = ['rev-parse', '--verify', '--quiet', 'HEAD']
	const named = probeGit({ root, args, noExit: [1], clean: true })
	if ('failed' in named) return NO_REPOSITORY_PATTERN.test(named.read) ? { no: true } : named
	if ('no' in named) return named
	// `rev-parse` answers the id of a commit git cannot read: only reading it tells
	return probeGit({ root, args: ['cat-file', 'commit', named.yes.trim()], clean: true })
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
 * when the commit holds no such package or its manifest or build config does not parse; unread when git fails a read.
 */
function declarationAtCommit(params: {
	root: string
	commit: string
	work: WorkTree
}): PackageDeclarationRead {
	const { root, commit, work } = params
	const probe = probeFileAtRef({ root, ref: commit, path: PACKAGE_MANIFEST_FILE, clean: true })
	if ('failed' in probe) {
		const unreadFile = { file: PACKAGE_MANIFEST_FILE, why: probe.read }
		return lotBaseUnreadOf({ root, commit, unreadFile })
	}
	if ('no' in probe) {
		const source = probeStepSourceAt({ root, commit })
		if ('unreadFile' in source) return lotBaseUnreadOf({ root, commit, ...source })
		if (!source.holds) return workTreeReadOf({ root, work })
		return readingAtCommit({ ...params, packageJson: NO_MANIFEST })
	}
	const path = `${shortOrFullOf({ root, commit })}:${PACKAGE_MANIFEST_FILE}`
	const atCommit = manifestOfText({ text: probe.yes, path })
	if ('unread' in atCommit) return unparsedBaseOf({ ...params, why: atCommit.unread.text })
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
	const prefix = probeGit({ root, args: ['rev-parse', '--show-prefix'], clean: true })
	if ('failed' in prefix) {
		const unreadFile = { file: DECLARATION_TEXTS.packageFolder, why: prefix.read }
		return lotBaseUnreadOf({ root, commit, unreadFile })
	}
	let unreadFile: UnreadFile | undefined
	const readFile = commitReaderOf({
		root,
		commit,
		prefix: 'yes' in prefix ? prefix.yes.trim() : '',
		onFailed: (failed) => {
			unreadFile ??= failed
		},
	})
	const build = readLeftOutKinds({ root, readFile })
	// a file git could not read is no missing file: its kinds would drop out in silence
	if (unreadFile !== undefined) return lotBaseUnreadOf({ root, commit, unreadFile })
	if ('unread' in build) {
		const values = { file: BUILD_CONFIG_FILE, why: build.unread.why }
		const why = fillMessage({ template: DECLARATION_TEXTS.configWhy, values })
		return unparsedBaseOf({ ...params, why })
	}
	const read = readPagesAt({ root, commit })
	if ('unreadFile' in read) return lotBaseUnreadOf({ root, commit, ...read })
	return { declaration: declarationOf({ packageJson, pages: read.pages, ...build }) }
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
	/** The package's folder from the repository's top. */
	prefix: string
	onFailed: (unreadFile: UnreadFile) => void
}): ConfigReader {
	const { root, commit, prefix, onFailed } = params
	return function readAtCommit(path) {
		const fromRoot = posix.relative(root, path)
		const [first, ...rest] = posix.join(prefix, fromRoot).split('/')
		if (first === '..' || [first, ...rest].includes('node_modules')) return readDiskFile(path)
		const probe = probeFileAtRef({ root, ref: commit, path: fromRoot, clean: true })
		if ('failed' in probe) onFailed({ file: fromRoot, why: probe.read })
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
 * Whether the commit holds what the gate reads a package without package.json from (`readStepSource`): a
 * `dialecte.json`, which declares a gate only, or the files of an inferred tool.
 */
function probeStepSourceAt(params: {
	root: string
	commit: string
}): { holds: boolean } | { unreadFile: UnreadFile } {
	const { root, commit } = params
	const sources = [[DIALECTE_JSON_FILE], ...INFERRED_TOOLS.map((tool) => tool.files)]
	for (const files of sources) {
		let held = true
		for (const file of files) {
			const probe = probeFileAtRef({ root, ref: commit, path: file, clean: true })
			if ('failed' in probe) return { unreadFile: { file, why: probe.read } }
			held = 'yes' in probe
			if (!held) break
		}
		if (held) return { holds: true }
	}
	return { holds: false }
}

/** The refusal over a read git failed. */
function gitUnreadOf(params: { what: string; why: string }): { unread: { text: string } } {
	return {
		unread: { text: fillMessage({ template: DECLARATION_TEXTS.gitUnread, values: params }) },
	}
}

/** The refusal over a file or folder of the lot base that git cannot read. */
function lotBaseUnreadOf(params: {
	root: string
	commit: string
	unreadFile: UnreadFile
}): PackageDeclarationRead {
	const { file, why } = params.unreadFile
	const values = { file, commit: shortOrFullOf(params) }
	const what = fillMessage({ template: DECLARATION_TEXTS.atLotBase, values })
	return gitUnreadOf({ what, why })
}

/** The worktree's declaration with the line saying why the base's, which does not parse, does not count. */
function unparsedBaseOf(params: {
	root: string
	commit: string
	work: WorkTree
	why: string
}): PackageDeclarationRead {
	const { why } = params
	const values = { commit: shortOrFullOf(params), why }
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

/** The skill pages `commit` holds, or the one git cannot read. */
function readPagesAt(params: {
	root: string
	commit: string
}): { pages: Page[] } | { unreadFile: UnreadFile } {
	const { root, commit } = params
	const args = ['ls-tree', '-r', '-z', '--name-only', commit, '--', SKILLS_FOLDER]
	const listing = probeGit({ root, args, clean: true })
	if ('failed' in listing) return { unreadFile: { file: SKILLS_FOLDER, why: listing.read } }
	const files = 'yes' in listing ? listing.yes.split('\0').filter(isSkillPagePath) : []
	const texts = readFilesAtRevision({ root, revision: commit, files })
	const pages: Page[] = []
	for (const file of files) {
		const markdown = texts.get(file)
		if (markdown !== undefined) {
			pages.push({ file, markdown })
			continue
		}
		// the batch read leaves out what it cannot read: read alone, the page says why
		const alone = probeGit({ root, args: ['show', `${commit}:./${file}`], clean: true })
		if ('failed' in alone) return { unreadFile: { file, why: alone.read } }
		if ('yes' in alone) pages.push({ file, markdown: alone.yes })
	}
	return { pages }
}
