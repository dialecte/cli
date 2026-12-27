/** What a package declares, read at the lot's base. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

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
import { DECLARATION_TEXTS } from './package-declaration.constants.ts'
import { resolveTddBase, shortCommitOf } from './tdd-base.ts'

import type { PackageJson } from '../package-json.types.ts'
import type { PackageDeclaration, PackageDeclarationRead } from './package-declaration.types.ts'

type Page = { file: string; markdown: string }

type WorkTreeRead = { manifest: PackageJson } | { unread: { text: string } }

/**
 * The declaration of the package at `root` (the package's root, which the paths it gives start from); `ref`
 * (`--base <ref>`) stands in only when the lot base cannot be resolved.
 */
export function readPackageDeclaration(params: {
	root: string
	ref?: string
}): PackageDeclarationRead {
	const { root, ref } = params
	const work = readWorkTreeManifest(root)
	if ('unread' in work) return work
	const packageJson = work.manifest
	if (readHeadOrNone(root) === undefined) return workTreeReadOf({ root, packageJson })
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
	return declarationAtCommit({ root, commit: base.commit, packageJson })
}

/** The declaration of the package at `root` (the package's root) as `commit` holds it. */
export function packageDeclarationAt(params: {
	root: string
	commit: string
}): PackageDeclarationRead {
	const work = readWorkTreeManifest(params.root)
	if ('unread' in work) return work
	return declarationAtCommit({ ...params, packageJson: work.manifest })
}

/** The declaration of a reading; the manifest's own when nothing reads. */
export function declarationOrManifest(params: {
	read: PackageDeclarationRead
	packageJson: PackageJson
}): PackageDeclaration {
	const { read } = params
	return 'unread' in read ? declarationOfManifest(params.packageJson) : read.declaration
}

/** What a manifest itself declares, with no skill page read. */
export function declarationOfManifest(packageJson: PackageJson): PackageDeclaration {
	return declarationOf({ packageJson, pages: [] })
}

function declarationOf(params: {
	packageJson: PackageJson
	pages: readonly Page[]
}): PackageDeclaration {
	const { dialecte } = params.packageJson
	return {
		productionFolders: dialecte?.tdd?.production ?? [],
		generatedDocs: [...(dialecte?.generatedDocs ?? []), ...apiJsonFilesOf(params)],
	}
}

/** The worktree's manifest, which must always read. */
function readWorkTreeManifest(root: string): WorkTreeRead {
	const read = readManifest({ root })
	if ('unread' in read) return { unread: { text: manifestRefusalOf(read) } }
	// without a package.json the gate's step source declares
	return { manifest: read.origin === 'package.json' ? read.manifest : readPackageJson(root) }
}

/** The worktree's declaration, its skill pages read from disk. */
function workTreeReadOf(params: { root: string; packageJson: PackageJson }): {
	declaration: PackageDeclaration
} {
	const { root, packageJson } = params
	return { declaration: declarationOf({ packageJson, pages: readWorkTreePages(root) }) }
}

/**
 * The declaration at `commit`, nothing declared for a package the commit holds without a package.json; the worktree's
 * when the commit holds no such package or its manifest does not read.
 */
function declarationAtCommit(params: {
	root: string
	commit: string
	/** The worktree's manifest. */
	packageJson: PackageJson
}): PackageDeclarationRead {
	const { root, commit, packageJson } = params
	const probe = probeFileAtRef({ root, ref: commit, path: PACKAGE_MANIFEST_FILE })
	if ('no' in probe) {
		if (!holdsStepSourceAt({ root, commit })) return workTreeReadOf({ root, packageJson })
		const pages = readPagesAt({ root, commit })
		return { declaration: declarationOf({ packageJson: NO_MANIFEST, pages }) }
	}
	if ('failed' in probe) return unreadBaseOf({ ...params, why: probe.read })
	const path = `${shortCommitOf({ root, commit })}:${PACKAGE_MANIFEST_FILE}`
	const atCommit = manifestOfText({ text: probe.yes, path })
	if ('unread' in atCommit) return unreadBaseOf({ ...params, why: atCommit.unread.text })
	const pages = readPagesAt({ root, commit })
	return { declaration: declarationOf({ packageJson: atCommit.manifest, pages }) }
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
	packageJson: PackageJson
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
