/**
 * No source reads a raw error message past the places still pending: an error's text has one reader.
 * @guard
 */
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { PENDING_RAW_ERROR_TEXTS, RAW_ERROR_TEXT } from '../../test/raw-error-text.constants.ts'
import { SOURCE_TREE_SCAN_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { describe, expect, it } from 'vitest'

const PACKAGE_ROOT = join(import.meta.dirname, '..', '..')

function rawErrorTextsIn(text: string): number {
	return [...text.matchAll(RAW_ERROR_TEXT)].length
}

/** Each source of the package, tests left out, that reads more raw messages than are pending for it. */
function filesPastPending(): { file: string; found: number }[] {
	const sources = globSync('src/**/*.ts', { cwd: PACKAGE_ROOT })
		.map((file) => file.replaceAll('\\', '/'))
		.filter((file) => !file.endsWith('.test.ts') && !file.includes('/__tests__/'))
		.sort()
	return sources.flatMap((file) => {
		const found = rawErrorTextsIn(readFileSync(join(PACKAGE_ROOT, file), 'utf8'))
		return found > (PENDING_RAW_ERROR_TEXTS[file] ?? 0) ? [{ file, found }] : []
	})
}

describe('the raw error messages of the sources', () => {
	it.each<{ name: string; source: string; found: number }>([
		{
			name: 'G1: a cast to Error, its message read → 1 found',
			source: 'fail((error as Error).message)',
			found: 1,
		},
		{
			name: 'G1: an instanceof Error test, its message read → 1 found',
			source: 'const why = error instanceof Error ? error.message : String(error)',
			found: 1,
		},
		{
			name: 'G1: a dotted name cast to Error, its message read → 1 found',
			source: 'fail((params.error as Error).message)',
			found: 1,
		},
		{
			name: 'G1: a message destructured from a cast to Error → 1 found',
			source: 'const { code, message } = params.error as NodeJS.ErrnoException',
			found: 1,
		},
		{
			name: 'G1: the one reader of an error → 0 found',
			source: 'fail(errorTextOf(error))',
			found: 0,
		},
	])('$name', ({ source, found }) => {
		const counted = rawErrorTextsIn(source)

		expect(counted).toBe(found)
	})

	it(
		'G2: every source of the package → none past its pending count',
		{ timeout: SOURCE_TREE_SCAN_CASE_TIMEOUT },
		() => {
			const past = filesPastPending()

			expect(past).toEqual([])
		},
	)
})
