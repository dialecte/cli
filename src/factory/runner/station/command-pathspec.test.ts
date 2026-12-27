/**
 * `git diff -- :/x` is read by git from the top of the worktree: what the rule allows is run by real git and reads
 * nothing outside it, a link that leaves it included.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { permissionRuleOf } from './permission-rule.ts'

import { afterEach, describe, expect, it } from 'vitest'

const made: string[] = []

afterEach(() => {
	for (const folder of made.splice(0)) rmSync(folder, { recursive: true, force: true })
})

function folderOf(prefix: string): string {
	const folder = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
	made.push(folder)
	return folder
}

/** A repository with a changed `x`, a folder outside it with its own `x`, and the link `out` to that folder. */
function foldersOf(): { worktree: string; outside: string; lotFolder: string } {
	const worktree = folderOf('dialecte-pathspec-')
	const outside = folderOf('dialecte-outside-')
	// the suite's setup keeps git to its own global config and no system one
	// dialecte-allow raw-git-repository: the factory's tests may not import the helpers outside it; no commit is made
	execFileSync('git', ['init', '--quiet'], { cwd: worktree })
	writeFileSync(join(worktree, 'x'), 'inside before\n')
	execFileSync('git', ['add', 'x'], { cwd: worktree })
	writeFileSync(join(worktree, 'x'), 'inside after\n')
	writeFileSync(join(outside, 'x'), 'outside text\n')
	symlinkSync(outside, join(worktree, 'out'))
	return { worktree, outside, lotFolder: folderOf('dialecte-lot-') }
}

function answerOf(params: { command: string; worktree: string; lotFolder: string }) {
	const { command, worktree, lotFolder } = params
	const rule = permissionRuleOf({
		access: 'review',
		station: 'reviewer',
		protectedFolders: [],
		worktree,
		lotFolder,
	})
	const rawInput = { command, description: 'a command' }
	const toolCall = { toolCallId: 'call-1', title: 'a command', kind: 'execute', rawInput }
	return rule({ request: { sessionId: 'session-a', toolCall, options: [] } })
}

/** The removed and added lines git prints for a command of plain words. */
function changedLinesOf(params: { command: string; worktree: string }): string[] {
	const [program = '', ...words] = params.command.split(' ')
	const output = execFileSync(program, words, { cwd: params.worktree, encoding: 'utf8' })
	return output.split('\n').filter((line) => /^[-+](?![-+]{2} )/u.test(line))
}

describe('permissionRuleOf: a pathspec from the top of the worktree -> allowed, reading nothing outside', () => {
	it.each<{ name: string; command: string; lines: string[] }>([
		{
			name: 'the changed file -> its change',
			command: 'git diff -- :/x',
			lines: ['-inside before', '+inside after'],
		},
		{
			name: 'the changed file and one through the link -> the change inside alone',
			command: 'git diff -- :/x :/out/x',
			lines: ['-inside before', '+inside after'],
		},
		{ name: 'a file through the link alone -> nothing', command: 'git diff -- :/out/x', lines: [] },
	])('$name', ({ command, lines }) => {
		const { worktree, lotFolder } = foldersOf()

		expect(answerOf({ command, worktree, lotFolder })).toEqual({
			decision: 'allow',
			because: 'git-diff',
		})
		expect(changedLinesOf({ command, worktree })).toEqual(lines)
	})
})

describe('permissionRuleOf: a pathspec that leaves the worktree -> held', () => {
	it.each<{ name: string; commandOf: (outside: string) => string }>([
		{ name: 'a .. segment -> operand-outside', commandOf: () => 'git diff -- :/../x' },
		{
			name: 'an absolute path outside -> operand-outside',
			commandOf: (outside) => `git diff -- x ${outside}/x`,
		},
	])('$name', ({ commandOf }) => {
		const { worktree, outside, lotFolder } = foldersOf()

		expect(answerOf({ command: commandOf(outside), worktree, lotFolder })).toEqual({
			decision: 'ask',
			because: 'operand-outside',
		})
	})
})
