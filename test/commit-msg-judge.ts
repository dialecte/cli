import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { runGate } from '../src/commands/gate.ts'
import { FILE } from './commit-set-lot.constants.ts'
import { commitSetLotOf } from './commit-set-lot.ts'
import { stageIn } from './scope-guard-lot.ts'
import { git, temporaryFolder, writeFiles } from './scratch-repository.ts'

import type { CommandResult } from '../src/lib/command-result.types.ts'
import type { RefusedParams } from './commit-msg-judge.types.ts'
import type { ScopeGuardLot } from './scope-guard-lot.types.ts'

/** The message file git would hand the hook: `text` in a folder of its own. */
export function messageFileOf(text: string): string {
	const file = join(temporaryFolder('dialecte-message-'), 'COMMIT_EDITMSG')
	writeFileSync(file, text)
	return file
}

/** `gate --commit-msg` in `cwd` for a message holding `text`. */
export function judge(params: {
	cwd: string
	text: string
	indexFile?: string
	/** The `GIT_EDITOR` git handed the hook: `'vi'` (an editor commit) when left out, `null` for none given. */
	gitEditor?: string | null
}): Promise<CommandResult> {
	const gitEditor = params.gitEditor === undefined ? 'vi' : params.gitEditor
	return runGate({
		cwd: params.cwd,
		argv: ['--commit-msg', messageFileOf(params.text)],
		...(params.indexFile !== undefined && { indexFile: params.indexFile }),
		...(gitEditor !== null && { gitEditor }),
	})
}

/** A lot with entry a staged and entries b and c left out: the commit the list declares as entry 1 of 3. */
export function declaredLot(): ScopeGuardLot {
	const lot = commitSetLotOf()
	stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })
	writeFiles({
		root: lot.worktree,
		files: { 'src/b1.ts': FILE, 'src/b2.ts': FILE, 'src/c.ts': FILE },
	})
	return lot
}

/** The exit and the whole output of a result, what a row compares. */
export function viewOf(result: CommandResult): { exitCode: number; output: string } {
	return { exitCode: result.exitCode, output: result.output }
}

/** The path of the index of the worktree `root`. */
export function indexFileOf(root: string): string {
	return git({ root, args: ['rev-parse', '--path-format=absolute', '--git-path', 'index'] }).trim()
}

/**
 * The refusal of entry 1 of 3 (expected message `feat: a`) for a title, with the cleanup clause. The text is written
 * out here on purpose: a test states what it expects and never imports the production text.
 */
export function refusedOf(params: RefusedParams): string {
	return `gate --commit-msg: the title is \`${params.title}\`, entry 1 of 3 of the brief's commit list is committed here; expected: feat: a (read under cleanup ${params.mode}: ${params.why}; a --cleanup flag is not visible to the hook)`
}
