/**
 * `commandDecisionOf`: a station's command allowed by one rule of its list, or held with a reason. The checks on
 * paths and names are injected, except in the last block, which looks at real names in a temporary worktree.
 */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
	decisionOf,
	LOT_FOLDER,
	pathsCheckedFor,
	rawInputOf,
	WORKTREE,
} from './__tests__/command-kit.ts'
import { commandDecisionOf } from './command-decision.ts'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { CommandAskReason, CommandRuleId } from './command-rule.types.ts'
import type { RunnableStation } from './station-run.types.ts'

/** `ls` with that many path operands. */
function listingOf(count: number): string {
	return `ls${' x'.repeat(count)}`
}

describe('commandDecisionOf: a command spelled by a rule of the list -> allowed with the rule id', () => {
	it.each<{ command: string; rule: CommandRuleId }>([
		{ command: 'pwd', rule: 'pwd' },
		{ command: 'ls', rule: 'ls' },
		{ command: 'ls -1 -a -l -h src', rule: 'ls' },
		{ command: 'ls .', rule: 'ls' },
		{ command: `ls ${WORKTREE}/src`, rule: 'ls' },
		{ command: `ls ${LOT_FOLDER}/brief.json`, rule: 'ls' },
		{ command: listingOf(8), rule: 'ls' },
		{ command: 'git status', rule: 'git-status' },
		{ command: 'git status --short --branch --porcelain', rule: 'git-status' },
		{ command: 'git status -- src README.md', rule: 'git-status' },
		{ command: 'git diff', rule: 'git-diff' },
		{ command: 'git diff --stat --numstat --name-only --name-status', rule: 'git-diff' },
		{ command: 'git diff --no-color --cached --check --unified=3', rule: 'git-diff' },
		{ command: 'git diff --diff-filter=A', rule: 'git-diff' },
		{ command: 'git diff --diff-filter=B', rule: 'git-diff' },
		{ command: 'git diff main HEAD', rule: 'git-diff' },
		{ command: 'git diff main...HEAD --stat', rule: 'git-diff' },
		{ command: 'git diff main..HEAD -- src/a.txt', rule: 'git-diff' },
		{ command: 'git diff -- a b c d e f g h', rule: 'git-diff' },
		{ command: 'git log', rule: 'git-log' },
		{ command: 'git log --oneline --stat --name-only --name-status', rule: 'git-log' },
		{ command: 'git log --no-color -p --max-count=20', rule: 'git-log' },
		{ command: 'git log origin/main HEAD -- src', rule: 'git-log' },
		{ command: 'git show HEAD', rule: 'git-show' },
		{ command: 'git show --stat --name-only --no-color HEAD main', rule: 'git-show' },
		{ command: 'git show main:src/b.ts', rule: 'git-show' },
		{ command: 'git log --max-count=9999', rule: 'git-log' },
	])('$command', ({ command, rule }) => {
		expect(decisionOf({ rawInput: rawInputOf(command) })).toEqual({
			decision: 'allow',
			because: rule,
		})
	})
})

describe('commandDecisionOf: a command that is not on the list -> held', () => {
	it.each<{ command: string; because: CommandAskReason }>([
		{ command: 'git', because: 'no-rule' },
		{ command: 'git -c x diff', because: 'no-rule' },
		{ command: 'git -C . diff', because: 'no-rule' },
		{ command: 'git add .', because: 'no-rule' },
		{ command: 'git difftool', because: 'no-rule' },
		{ command: 'npx vitest run', because: 'no-rule' },
		{ command: 'npm run type-check', because: 'no-rule' },
		{ command: 'rm x', because: 'no-rule' },
		{ command: 'cat x', because: 'no-rule' },
		{ command: 'dialecte tdd status', because: 'no-rule' },
		{ command: 'npx dialecte tdd status', because: 'no-rule' },
		{ command: 'npx @dialecte/cli lot status', because: 'no-rule' },
		{ command: 'node dist/cli.js lot status', because: 'no-rule' },
		{ command: './node_modules/.bin/dialecte gate', because: 'no-rule' },
		{ command: '/bin/ls', because: 'no-rule' },
		{ command: 'git diff --output=x', because: 'flag-not-listed' },
		{ command: 'git diff --ext-diff', because: 'flag-not-listed' },
		{ command: 'git diff --textconv', because: 'flag-not-listed' },
		{ command: 'ls =x', because: 'not-plain' },
		{ command: 'git status | cat', because: 'not-plain' },
	])('$command', ({ command, because }) => {
		expect(decisionOf({ rawInput: rawInputOf(command) })).toEqual({ decision: 'ask', because })
	})

	it('an input with an extra key -> extra-input', () => {
		const rawInput = { ...rawInputOf('pwd'), dangerouslyDisableSandbox: true }

		expect(decisionOf({ rawInput })).toEqual({ decision: 'ask', because: 'extra-input' })
	})

	it('an edit station runs a listed command', () => {
		expect(decisionOf({ station: 'test-writer', rawInput: rawInputOf('ls src') })).toEqual({
			decision: 'allow',
			because: 'ls',
		})
	})

	it.each<{ station: RunnableStation; command: string }>([
		{ station: 'test-writer', command: 'git status' },
		{ station: 'implementer', command: 'git diff' },
		{ station: 'fixer', command: 'git log' },
		// a station the table has no row for
		{ station: 'implementer-strong' as RunnableStation, command: 'pwd' },
	])('$station, $command -> no-rule', ({ station, command }) => {
		expect(decisionOf({ station, rawInput: rawInputOf(command) })).toEqual({
			decision: 'ask',
			because: 'no-rule',
		})
	})
})

describe('commandDecisionOf: a flag that is not spelled as the rule has it -> flag-not-listed', () => {
	it.each<string>([
		'pwd -L',
		'ls -al',
		'ls -R',
		'git status --stat',
		'git status --short=yes',
		'git log --unified=3',
		'git log --max-count 5',
		'git log -n5',
		'git show -p HEAD',
		'git diff --unified',
		'git diff --unified=',
		'git diff --unified=abc',
		'git diff --unified=99999',
		'git diff --diff-filter=AM',
		'git diff --diff-filter=Z',
		'git diff --diff-filter=a',
		'git show -abc',
		'git diff -- src -- README.md',
		'git show HEAD -- src',
		'ls -- src',
		'ls -',
		'git log --output=x',
		'git log --ext-diff',
		'git show --output=x',
		'git show --ext-diff',
		'git show --textconv',
		'git diff --no-index a b',
		'git diff -- --output=x',
		'git diff --unified=3x',
		'git diff --unified=1e3',
		'git diff --unified=-1',
	])('%s', (command) => {
		expect(decisionOf({ rawInput: rawInputOf(command) })).toEqual({
			decision: 'ask',
			because: 'flag-not-listed',
		})
	})
})

describe('commandDecisionOf: an operand the rule cannot take -> held', () => {
	it.each<{ command: string; because: CommandAskReason }>([
		{ command: 'ls ../x', because: 'operand-outside' },
		{ command: 'ls /etc', because: 'operand-outside' },
		{ command: 'ls src /etc', because: 'operand-outside' },
		{ command: 'git status -- /etc/hosts', because: 'operand-outside' },
		{ command: 'git diff -- ../x', because: 'operand-outside' },
		{ command: 'git log -- src/../../x', because: 'operand-outside' },
		{ command: 'git diff src/../../x src/a.txt', because: 'operand-shape' },
		{ command: 'git diff a/./b c', because: 'operand-shape' },
		{ command: 'git diff ..', because: 'operand-shape' },
		{ command: 'git log .', because: 'operand-shape' },
		{ command: 'git show a//b', because: 'operand-shape' },
		{ command: 'git show main/', because: 'operand-shape' },
		{ command: 'git diff /etc/hosts', because: 'operand-shape' },
		{ command: 'git show .hidden', because: 'operand-shape' },
		{ command: 'git show :/word', because: 'operand-shape' },
		{ command: 'git show @', because: 'operand-shape' },
		{ command: 'git show a=b', because: 'operand-shape' },
		{ command: 'git diff README.md', because: 'operand-shape' },
		{ command: 'git log src', because: 'operand-shape' },
		{ command: 'git show src/a.txt', because: 'operand-shape' },
		{ command: 'git diff main..there', because: 'operand-shape' },
		{ command: 'git diff main src/a.txt', because: 'operand-shape' },
		{ command: 'git diff a b c', because: 'operand-count' },
		{ command: 'git log a b c', because: 'operand-count' },
		{ command: 'git show a b c', because: 'operand-count' },
		{ command: 'git status src', because: 'operand-count' },
		{ command: 'pwd x', because: 'operand-count' },
		{ command: listingOf(9), because: 'operand-count' },
		{ command: 'git diff -- a b c d e f g h i', because: 'operand-count' },
	])('$command', ({ command, because }) => {
		expect(decisionOf({ rawInput: rawInputOf(command) })).toEqual({ decision: 'ask', because })
	})

	it('a path operand is checked as the text join, its .. not folded', () => {
		expect(pathsCheckedFor('ls src/../x /etc')).toEqual([`${WORKTREE}/src/../x`, '/etc'])
	})
})

describe('commandDecisionOf: a revision that names something in the worktree, on real files', () => {
	let base = ''

	beforeAll(() => {
		base = mkdtempSync(join(tmpdir(), 'dialecte-command-decision-'))
		mkdirSync(join(base, 'folder'))
		writeFileSync(join(base, 'file.txt'), 'text')
		symlinkSync(join(base, 'missing'), join(base, 'dangling'))
	})

	afterAll(() => {
		rmSync(base, { recursive: true, force: true })
	})

	it.each<{ name: string; word: string; answer: object }>([
		{
			name: 'a file -> operand-shape',
			word: 'file.txt',
			answer: { decision: 'ask', because: 'operand-shape' },
		},
		{
			name: 'a folder -> operand-shape',
			word: 'folder',
			answer: { decision: 'ask', because: 'operand-shape' },
		},
		{
			name: 'a dangling link -> operand-shape',
			word: 'dangling',
			answer: { decision: 'ask', because: 'operand-shape' },
		},
		{
			name: 'a name that is not there -> allowed',
			word: 'main',
			answer: { decision: 'allow', because: 'git-show' },
		},
	])('$name', ({ word, answer }) => {
		expect(
			commandDecisionOf({
				station: 'reviewer',
				rawInput: rawInputOf(`git show ${word}`),
				worktree: base,
				isInside: () => true,
			}),
		).toEqual(answer)
	})

	it('a name under a file -> a decision, no throw', () => {
		expect(() =>
			commandDecisionOf({
				station: 'reviewer',
				rawInput: rawInputOf('git show file.txt/x'),
				worktree: base,
				isInside: () => true,
			}),
		).not.toThrow()
	})
})
