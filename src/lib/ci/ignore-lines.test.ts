/** The text a package's `.gitignore` should have: the cli's lines added when missing, the rest kept. */
import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { ignoreFileWith } from './ignore-lines.ts'

import { describe, expect, it } from 'vitest'

const COMMENT = '# Files of the dialecte cli, never committed (added by dialecte ci sync)'
const LINE = '/.dialecterc.local*'
const ADDED = `${COMMENT}\n${LINE}\n`

/** A folder whose `.gitignore` holds `text`; no file when it is undefined. */
function packageWith(text: string | undefined): string {
	const root = temporaryFolder('dialecte-ignore-lines-')
	if (text !== undefined) writeFiles({ root, files: { '.gitignore': text } })
	return root
}

describe('ignoreFileWith', () => {
	it.each([
		{ name: 'no .gitignore', text: undefined },
		{ name: 'an empty .gitignore', text: '' },
	])('$name → the comment and the line, no empty line first', ({ text }) => {
		expect(ignoreFileWith({ root: packageWith(text) })).toBe(ADDED)
	})

	it.each([
		{ name: 'a file without the line', text: 'node_modules\ndist\n' },
		{ name: 'a file without the line nor a last line end', text: 'node_modules\ndist' },
	])('$name → the old text, an empty line, the comment, the line', ({ text }) => {
		expect(ignoreFileWith({ root: packageWith(text) })).toBe(`node_modules\ndist\n\n${ADDED}`)
	})

	it.each([
		{ name: 'the line first', text: `${LINE}\ndist\n` },
		{ name: 'the line last', text: `dist\n${LINE}\n` },
		{ name: 'the line with a carriage return', text: `dist\r\n${LINE}\r\nbuild\r\n` },
	])('$name → the text unchanged', ({ text }) => {
		expect(ignoreFileWith({ root: packageWith(text) })).toBe(text)
	})

	it('*.local alone → the line is added', () => {
		expect(ignoreFileWith({ root: packageWith('*.local\n') })).toBe(`*.local\n\n${ADDED}`)
	})

	it('the comment there, its line deleted, text after it → the line back under the one comment', () => {
		expect(ignoreFileWith({ root: packageWith(`dist\n\n${COMMENT}\nbuild\n`) })).toBe(
			`dist\n\n${ADDED}build\n`,
		)
	})
})
