/** A `[...]` set in a pytest pattern is read as Python's `fnmatch` reads it, a backward range included. */
import { createScratchRepository } from '../../../test/scratch-repository.ts'
import { isPytestTestFile } from './pytest-test-file.ts'

import { describe, expect, it } from 'vitest'

/**
 * Whether pytest collects `file` under a `pytest.ini` holding `option` (`testb` always exists), or that it throws, so
 * a row fails on its assertion.
 */
function collects(params: { option: string; file: string }): boolean | string {
	const root = createScratchRepository({
		'pytest.ini': `[pytest]\n${params.option}\n`,
		'testb/x_test.py': '',
		[params.file]: '',
	})
	try {
		return isPytestTestFile({ root, file: params.file })
	} catch {
		return 'throws'
	}
}

describe('a set of a pytest pattern', () => {
	it.each([
		{
			row: 'K1: a backward range alone holds nothing',
			option: 'python_files = [z-a]_*.py',
			file: 'tests/z_a.py',
			expected: false,
		},
		{
			row: 'K2: the other member stands',
			option: 'python_files = [z-ab]_*.py',
			file: 'tests/b_a.py',
			expected: true,
		},
		{
			row: 'K3: the range ends do not match',
			option: 'python_files = [z-ab]_*.py',
			file: 'tests/z_a.py',
			expected: false,
		},
		{
			row: 'K4: the complement of nothing',
			option: 'python_files = [!z-a]_*.py',
			file: 'tests/m_a.py',
			expected: true,
		},
		{
			row: 'K5: a `!` left first makes a complement',
			option: 'python_files = [z-a!b]_*.py',
			file: 'tests/m_a.py',
			expected: true,
		},
		{
			row: 'K6: a testpaths entry, the folder matched',
			option: 'testpaths = test[z-ab]',
			file: 'testb/x_test.py',
			expected: true,
		},
		{
			row: 'K7: a testpaths entry, another folder',
			option: 'testpaths = test[z-ab]',
			file: 'testz/x_test.py',
			expected: false,
		},
		{
			row: 'K8: a norecursedirs entry skips nothing',
			option: 'norecursedirs = [z-a]*',
			file: 'tests/x_test.py',
			expected: true,
		},
		{
			row: 'K9: a range past the first plane',
			option: 'python_files = [😀-😂]_*.py',
			file: 'tests/😁_a.py',
			expected: true,
		},
		{
			row: 'K10: a closing bracket first',
			option: 'python_files = []a]_*.py',
			file: 'tests/]_a.py',
			expected: true,
		},
		{
			row: 'K11: a hyphen last is a member',
			option: 'python_files = [a-]_*.py',
			file: 'tests/-_a.py',
			expected: true,
		},
		{
			row: 'K12: a caret first is a member',
			option: 'python_files = [^a]_*.py',
			file: 'tests/^_a.py',
			expected: true,
		},
		{
			row: 'K13: a caret first makes no complement',
			option: 'python_files = [^a]_*.py',
			file: 'tests/b_a.py',
			expected: false,
		},
		{
			row: 'K14: a range with equal ends holds its end',
			option: 'python_files = [a-a]_*.py',
			file: 'tests/a_a.py',
			expected: true,
		},
	])('$row', function (row) {
		expect(collects(row)).toBe(row.expected)
	})
})
