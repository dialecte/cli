/** `withoutFlagValues`: the arguments of one vitest command (past the vitest word) without the values its options take. */
import { withoutFlagValues } from './vitest-flag-values.ts'

import { describe, expect, it } from 'vitest'

/** The words of a command line, split on spaces. */
function wordsOf(line: string): string[] {
	return line.split(' ')
}

describe('withoutFlagValues: a value flag drops its value', () => {
	it.each([
		{ line: '--config x.ts', kept: ['--config'] },
		{ line: '-c x.ts', kept: ['-c'] },
		{ line: '--dir src', kept: ['--dir'] },
		{ line: '--test-timeout 5000', kept: ['--test-timeout'] },
		{ line: '--test-name-pattern foo', kept: ['--test-name-pattern'] },
		{ line: '-t foo', kept: ['-t'] },
		{ line: '--testTimeout 5', kept: ['--testTimeout'] },
		{ line: '--sequence.seed 3', kept: ['--sequence.seed'] },
		{ line: '--update all', kept: ['--update'] },
		{ line: '--silent passed-only', kept: ['--silent'] },
	])('$line → $kept', ({ line, kept }) => {
		expect(withoutFlagValues({ words: wordsOf(line) })).toEqual(kept)
	})
})

describe('withoutFlagValues: the words a value flag does not take', () => {
	it('the = form is one word and takes nothing', () => {
		expect(withoutFlagValues({ words: ['--config=x.ts', 'a.test.ts'] })).toEqual([
			'--config=x.ts',
			'a.test.ts',
		])
	})

	it('a value that starts with - is not taken, and a flag at the end takes nothing', () => {
		expect(withoutFlagValues({ words: ['--dir', '-x'] })).toEqual(['--dir', '-x'])
		expect(withoutFlagValues({ words: ['--dir'] })).toEqual(['--dir'])
	})

	it('an unknown flag keeps its next word, and a word that is no flag is kept', () => {
		expect(withoutFlagValues({ words: ['--foo', 'bar'] })).toEqual(['--foo', 'bar'])
		expect(withoutFlagValues({ words: ['--foo', 'true'] })).toEqual(['--foo', 'true'])
		expect(withoutFlagValues({ words: ['a.test.ts'] })).toEqual(['a.test.ts'])
	})

	it('the reader is applied once: the word after a value stays', () => {
		expect(withoutFlagValues({ words: ['--config', 'x.ts', 'a.test.ts'] })).toEqual([
			'--config',
			'a.test.ts',
		])
	})
})

describe('withoutFlagValues: a boolean flag takes only true or false', () => {
	it.each([
		{ line: '--coverage.enabled true', kept: ['--coverage.enabled'] },
		{ line: '--coverage.enabled false', kept: ['--coverage.enabled'] },
		{ line: '--globals a.test.ts', kept: ['--globals', 'a.test.ts'] },
	])('$line → $kept', ({ line, kept }) => {
		expect(withoutFlagValues({ words: wordsOf(line) })).toEqual(kept)
	})

	it.each([
		{ line: '--pass-with-no-tests true', kept: ['--pass-with-no-tests', 'true'] },
		{ line: '--no-color true', kept: ['--no-color', 'true'] },
		{ line: '--no-globals true', kept: ['--no-globals', 'true'] },
	])('a dashed boolean or a --no- word takes nothing: $line → $kept', ({ line, kept }) => {
		expect(withoutFlagValues({ words: wordsOf(line) })).toEqual(kept)
	})
})
