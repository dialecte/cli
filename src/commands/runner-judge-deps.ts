import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

import { findPackageFolder } from '../lib/find-package-folder.ts'
import { tryReadGit } from '../lib/git.ts'
import { listStatusPaths, workTreeTopOf } from '../lib/review-rounds/worktree-state.ts'
import {
	JUDGED_FILE_FAULTS,
	JUDGED_FILE_MAX_BYTES,
	KIND_FILE_EXTENSION,
	KINDS_FOLDER,
} from './runner-judge.constants.ts'

import type { JudgementDeps } from '../factory/judgement/judgement.types.ts'
import type { RunnerCall } from './runner.types.ts'

/** The deps of one judgement: those of the call, with the readers of kinds, of the judged file and of the work tree. */
export function judgementDepsOf(call: Pick<RunnerCall, 'cwd' | 'deps'>): JudgementDeps {
	const { cwd, deps } = call
	const folder = join(findPackageFolder(), KINDS_FOLDER)

	function kindNames(): readonly string[] {
		return readdirSync(folder)
			.filter((file) => file.endsWith(KIND_FILE_EXTENSION))
			.map((file) => file.slice(0, -KIND_FILE_EXTENSION.length))
			.sort()
	}

	return {
		...deps,
		kindNames,
		// only a listed name is read: a path or an empty name reaches no file
		kindFile: ({ name }) =>
			kindNames().includes(name)
				? readFileSync(join(folder, `${name}${KIND_FILE_EXTENSION}`))
				: undefined,
		subjectOf: ({ file }) => subjectAt({ path: resolve(cwd, file) }),
		treeOf: ({ cwd: from }) => treeAt({ folder: from }),
		keepRun: keepNoRun,
	}
}

/** Stands for the writer until the command is wired to it. */
function keepNoRun(): never {
	throw new Error('not implemented: keepRun')
}

/** The judged file, its hash and its text from the same bytes, or why it cannot be judged. */
function subjectAt(params: { path: string }): ReturnType<JudgementDeps['subjectOf']> {
	const { path } = params
	let bytes: Buffer
	try {
		const stat = statSync(path)
		// a folder, or a pipe that would never end
		if (!stat.isFile()) return { why: JUDGED_FILE_FAULTS.unreadable }
		if (stat.size > JUDGED_FILE_MAX_BYTES) return { why: JUDGED_FILE_FAULTS.tooLarge }
		bytes = readFileSync(path)
	} catch {
		return { why: JUDGED_FILE_FAULTS.unreadable }
	}
	if (bytes.length === 0) return { why: JUDGED_FILE_FAULTS.empty }
	if (bytes.length > JUDGED_FILE_MAX_BYTES) return { why: JUDGED_FILE_FAULTS.tooLarge }

	const text = textOf({ bytes })
	if (text === undefined) return { why: JUDGED_FILE_FAULTS.notText }
	const hash = createHash('sha256').update(bytes).digest('hex')

	return { name: basename(path), hash, text }
}

/** The bytes as UTF-8 text, or undefined when they are none. */
function textOf(params: { bytes: Buffer }): string | undefined {
	if (params.bytes.includes(0)) return undefined
	try {
		return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(params.bytes)
	} catch {
		return undefined
	}
}

/** The work tree of a folder with its head and whether it has local changes; undefined when git gives none. */
function treeAt(params: { folder: string }): ReturnType<JudgementDeps['treeOf']> {
	try {
		const root = workTreeTopOf(params.folder)
		if (root === undefined) return undefined
		const head = tryReadGit({ root, args: ['rev-parse', 'HEAD'] })?.trim()
		if (head === undefined) return undefined
		const { paths, nestedRepositories } = listStatusPaths(root)
		return { root, head, changed: paths.length + nestedRepositories.length > 0 }
	} catch {
		return undefined
	}
}
