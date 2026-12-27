/**
 * What a review read: two fingerprints of what a lot changes against its base, so a review can be held to
 * the content it read. Each side of a file counts, so a conflict solved by keeping the lot's version reads differently.
 */
import { createHash } from 'node:crypto'

import { OWN_CHANGE_NO_BASE } from '../events/events.constants.ts'
import { computeStateTree } from '../gate-records/state-hash.ts'
import { readGit } from '../git.ts'
import { readPackageJson } from '../package-json.ts'
import { resolveTddBase } from '../tdd/tdd-base.ts'
import { isPackageTestCode } from '../tdd/tdd-files.ts'

import type { ChangedFile, OwnChange } from './own-change.types.ts'

/** What the lot changes: its worktree now, or `commit`'s tree when given; throws when git or the lot base cannot be read. */
export function ownChangeOf(params: { root: string; commit?: string }): OwnChange {
	const { root, commit } = params
	const packageJson = readPackageJson(root)
	const base = resolveTddBase({ root, packageJson })
	if ('failure' in base) throw new Error(base.failure)
	// HEAD as the base would read every committed change as none
	if (base.kind === 'head') throw new Error(OWN_CHANGE_NO_BASE)
	const tree = commit === undefined ? computeStateTree(root) : `${commit}^{tree}`
	const files = changedFilesOf({ root, from: base.commit, to: tree })
	return {
		change: fingerprintOf({ files }),
		tests: fingerprintOf({
			files: files.filter((file) => isPackageTestCode({ root, file: file.path, packageJson })),
		}),
	}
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
