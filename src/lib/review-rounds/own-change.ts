/**
 * What a review read: two fingerprints of what a lot changes against its base, so a review can be held to
 * the content it read. Each side of a file counts, so a conflict solved by keeping the lot's version reads differently.
 */
import { createHash } from 'node:crypto'
import { dirname, join, relative, sep } from 'node:path'

import { OWN_CHANGE_NO_BASE } from '../events/events.constants.ts'
import { computeStateTree } from '../gate-records/state-hash.ts'
import { readGit } from '../git.ts'
import { readManifest, readPackageJson } from '../package-json.ts'
import { packageRootOf } from '../package-root.ts'
import { packageDeclarationAt, readPackageDeclaration } from '../tdd/package-declaration.ts'
import { resolveTddBase } from '../tdd/tdd-base.ts'
import { isPackageTestCode } from '../tdd/tdd-files.ts'
import { workTreeTopOf } from './worktree-state.ts'

import type { PackageDeclaration } from '../tdd/package-declaration.types.ts'
import type { ChangedFile, OwnChange } from './own-change.types.ts'

/** What the lot changes: its worktree now, or `commit`'s tree when given; throws when git or the lot base cannot be read. */
export function ownChangeOf(params: { root: string; commit?: string }): OwnChange {
	const { commit } = params
	// the same reading whatever folder of the worktree asks
	const root = workTreeTopOf(params.root) ?? params.root
	const packageJson = readPackageJson(root)
	const base = resolveTddBase({ root, packageJson })
	if ('failure' in base) throw new Error(base.failure)
	// HEAD as the base would read every committed change as none
	if (base.kind === 'head') throw new Error(OWN_CHANGE_NO_BASE)
	const declared = readPackageDeclaration({ root, base })
	if ('unread' in declared) throw new Error(declared.unread.text)
	const tree = commit === undefined ? computeStateTree(root) : `${commit}^{tree}`
	const files = changedFilesOf({ root, from: base.commit, to: tree })
	return {
		change: fingerprintOf({ files }),
		tests: fingerprintOf({
			files: testFilesOf({
				top: root,
				declaration: declared.declaration,
				base: base.commit,
				files,
			}),
		}),
	}
}

/**
 * The files that are test code to the worktree top or to their nearest package below it; a file the top reads as test
 * code counts even if a nested package declares it production. Each package's declaration is the lot base's. A nested
 * package.json that does not parse leaves the top alone; a parsed one whose declaration is unread throws its text, so no
 * changed test drops out of the fingerprint.
 */
function testFilesOf(params: {
	top: string
	/** What the top declares. */
	declaration: PackageDeclaration
	/** The lot base commit the declarations are read at. */
	base: string
	files: readonly ChangedFile[]
}): ChangedFile[] {
	const { top, files } = params
	const nested = new Map<string, PackageDeclaration | undefined>()
	return files.filter((file) => {
		if (isPackageTestCode({ root: top, file: file.path, declaration: params.declaration }))
			return true
		const root = packageRootOf(join(top, dirname(file.path)))
		if (!root?.startsWith(`${top}${sep}`)) return false
		if (!nested.has(root)) nested.set(root, nestedDeclarationOf({ top, root, base: params.base }))
		const declaration = nested.get(root)
		if (declaration === undefined) return false
		const inPackage = file.path.slice(relative(top, root).length + 1)
		return isPackageTestCode({ root, file: inPackage, declaration })
	})
}

/** What the nested package at `root` declares at `base`; `undefined` when its package.json does not parse. */
function nestedDeclarationOf(params: {
	top: string
	root: string
	base: string
}): PackageDeclaration | undefined {
	const { top, root, base } = params
	if ('unread' in readManifest({ root })) return undefined
	const read = packageDeclarationAt({ root, commit: base })
	// the unread text names files relative to the package
	if ('unread' in read) throw new Error(`${relative(top, root)}: ${read.unread.text}`)
	return read.declaration
}

/** Every file that differs between the two trees, with its mode and content id on both sides. */
function changedFilesOf(params: { root: string; from: string; to: string }): ChangedFile[] {
	const { root, from, to } = params
	const fields = readGit({
		root,
		args: ['diff-tree', '-r', '-z', '--no-renames', from, to],
	}).split('\0')
	const files: ChangedFile[] = []
	// `:<mode before> <mode after> <id before> <id after> <status>`, then the path
	for (let index = 0; index + 1 < fields.length; index += 2) {
		const [modeBefore, modeAfter, idBefore, idAfter] = fields[index].slice(1).split(' ')
		files.push({
			path: fields[index + 1],
			sides: `${modeBefore} ${idBefore} ${modeAfter} ${idAfter}`,
		})
	}
	return files
}

/** sha256 over one sorted line per file. */
function fingerprintOf(params: { files: readonly ChangedFile[] }): string {
	const lines = params.files.map((file) => `${file.path}\0${file.sides}\n`).sort()
	return createHash('sha256').update(lines.join('')).digest('hex')
}
