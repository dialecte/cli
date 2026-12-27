/** `commandReadingOf`: a command request's input read as the plain words of one command, or not at all. */
import { rawInputOf } from './__tests__/command-kit.ts'
import { commandReadingOf } from './command-reading.ts'

import { describe, expect, it } from 'vitest'

/** `ls ` and then letters, the given number of characters in all. */
function commandOfLength(length: number): string {
	return `ls ${'a'.repeat(length - 3)}`
}

describe('commandReadingOf: one plain command -> its words', () => {
	it.each<{ name: string; rawInput: unknown; words: string[] }>([
		{ name: 'one word', rawInput: rawInputOf('pwd'), words: ['pwd'] },
		{
			name: 'words split on single spaces',
			rawInput: rawInputOf('git diff --stat main...HEAD -- src/a.txt'),
			words: ['git', 'diff', '--stat', 'main...HEAD', '--', 'src/a.txt'],
		},
		{ name: 'a command with no description', rawInput: { command: 'pwd' }, words: ['pwd'] },
		{
			name: 'every plain punctuation mark',
			rawInput: rawInputOf('ls a._/@%+=:,-b'),
			words: ['ls', 'a._/@%+=:,-b'],
		},
		{
			name: 'an = inside a word',
			rawInput: rawInputOf('git log --max-count=3'),
			words: ['git', 'log', '--max-count=3'],
		},
		{
			name: 'a command of 400 characters',
			rawInput: rawInputOf(commandOfLength(400)),
			words: ['ls', 'a'.repeat(397)],
		},
	])('$name', ({ rawInput, words }) => {
		expect(commandReadingOf({ rawInput })).toEqual({ words })
	})
})

describe('commandReadingOf: anything but plain words -> not-plain', () => {
	it.each<{ name: string; command: string }>([
		{ name: 'a ;', command: 'pwd; ls' },
		{ name: 'a &&', command: 'pwd && ls' },
		{ name: 'a single &', command: 'pwd &' },
		{ name: 'a pipe', command: 'git status | cat' },
		{ name: 'a backtick', command: 'ls `pwd`' },
		{ name: 'a $( substitution', command: 'ls $(pwd)' },
		{ name: 'a variable', command: 'ls $HOME' },
		{ name: 'a > redirect', command: 'pwd > out.txt' },
		{ name: 'a < redirect', command: 'ls < in.txt' },
		{ name: 'an error redirect', command: 'git status 2>&1' },
		{ name: 'a double quote', command: 'ls "src"' },
		{ name: 'a single quote', command: "ls 'src'" },
		{ name: 'a *', command: 'ls *.ts' },
		{ name: 'a ?', command: 'ls a?.ts' },
		{ name: 'a bracket', command: 'ls [ab].ts' },
		{ name: 'a brace', command: 'ls {a,b}' },
		{ name: 'a parenthesis', command: '(pwd)' },
		{ name: 'a !', command: 'ls !x' },
		{ name: 'a #', command: 'pwd #x' },
		{ name: 'a backslash', command: 'ls a\\ b' },
		{ name: 'a ~', command: 'ls ~/x' },
		{ name: 'a ^', command: 'git show HEAD^' },
		{ name: 'a newline', command: 'pwd\nls' },
		{ name: 'a tab', command: 'ls\tsrc' },
		{ name: 'a carriage return', command: 'pwd\rls' },
		{ name: 'a no-break space', command: 'ls\u00a0src' },
		{ name: 'a letter outside the plain set', command: 'ls caf\u00e9' },
		{ name: 'a double space', command: 'ls  src' },
		{ name: 'a leading space', command: ' pwd' },
		{ name: 'a trailing space', command: 'pwd ' },
		{ name: 'no character at all', command: '' },
		{ name: 'a word starting with =', command: 'ls =x' },
		{ name: 'a program spelled with a leading =', command: '=ls src' },
		{ name: 'a command of 401 characters', command: commandOfLength(401) },
	])('$name', ({ command }) => {
		expect(commandReadingOf({ rawInput: rawInputOf(command) })).toEqual({ because: 'not-plain' })
	})
})

describe('commandReadingOf: an input that holds no readable command -> not-plain', () => {
	it.each<{ name: string; rawInput: unknown }>([
		{ name: 'no input at all', rawInput: undefined },
		{ name: 'a null input', rawInput: null },
		{ name: 'a text input', rawInput: 'pwd' },
		{ name: 'a list input', rawInput: ['pwd'] },
		{ name: 'no command', rawInput: { description: 'a command' } },
		{ name: 'a number for a command', rawInput: rawInputOf(3) },
		{ name: 'a list for a command', rawInput: rawInputOf(['pwd']) },
	])('$name', ({ rawInput }) => {
		expect(commandReadingOf({ rawInput })).toEqual({ because: 'not-plain' })
	})
})

describe('commandReadingOf: an input with a key beyond command and description -> extra-input', () => {
	it.each<{ name: string; rawInput: Record<string, unknown> }>([
		{
			name: 'the sandbox turned off',
			rawInput: { ...rawInputOf('pwd'), dangerouslyDisableSandbox: true },
		},
		{ name: 'a background run', rawInput: { ...rawInputOf('pwd'), run_in_background: false } },
		{ name: 'a timeout', rawInput: { ...rawInputOf('pwd'), timeout: 1000 } },
		{ name: 'an unknown key', rawInput: { ...rawInputOf('pwd'), cwd: '/' } },
		{ name: 'an extra key beside no command', rawInput: { timeout: 1000 } },
	])('$name', ({ rawInput }) => {
		expect(commandReadingOf({ rawInput })).toEqual({ because: 'extra-input' })
	})
})
