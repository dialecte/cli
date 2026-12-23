/** The helpers of the `config set` tests: the real path a line prints, the line of a write and the parts of a refusal. */
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'

import { answerOf } from '../../../test/config-call.ts'
import { FIX_FIRST_PATTERN } from './config-set-call.constants.ts'

import type { CommandResult } from '../../lib/command-result.types.ts'
import type { SettingsWorkspace } from '../../lib/config/__tests__/settings-workspace.types.ts'

/** The path of `file` as the cli prints it: its nearest existing folder resolved, the rest appended. */
export function realPathOf(file: string): string {
	const missing: string[] = []
	let folder = file
	while (!existsSync(folder)) {
		missing.unshift(basename(folder))
		folder = dirname(folder)
	}
	return join(realpathSync.native(folder), ...missing)
}

/** A line with the temporary folder spelled as its real path, whichever spelling the cli printed. */
function realSpellingOf(line: string): string {
	const marker = '\u0000'
	const real = realpathSync.native(tmpdir())
	return line.replaceAll(real, marker).replaceAll(tmpdir(), real).replaceAll(marker, real)
}

/** The exit code and the printed lines of an answer, the paths in them as real paths. */
// dialecte-allow duplicate-read: it reads the lines a call printed, with real paths; the production notSetAnswer builds them
export function setAnswerOf(result: CommandResult): { exitCode: number; lines: string[] } {
	const answer = answerOf(result)
	return { exitCode: answer.exitCode, lines: answer.lines.map(realSpellingOf) }
}

/** The text of a file; null when it is absent. */
export function textOrAbsent(file: string): string | null {
	return existsSync(file) ? readFileSync(file, 'utf8') : null
}

/** The one line `set` prints once `key` is written to `file`. */
// dialecte-allow duplicate-read: it spells the line a call printed for a test to compare; the production code builds it
export function writtenLineOf(params: { key: string; file: string }): string {
	return `config set: ${params.key} written to ${realPathOf(params.file)}`
}

/** The file a fix-first refusal names, and whether it carries a line number and a problem. */
export function fixFirstOf(line: string): { file: string | undefined; numbered: boolean } {
	const parts = FIX_FIRST_PATTERN.exec(line)
	return { file: parts?.[1], numbered: parts !== null }
}

/** The text of the files `set` must never write: config.yml, `.dialecterc`, the policy file (null for an absent one). */
export function otherFilesOf(workspace: SettingsWorkspace): (string | null)[] {
	return [workspace.personalFile, workspace.projectFile, workspace.policyFile].map(textOrAbsent)
}
