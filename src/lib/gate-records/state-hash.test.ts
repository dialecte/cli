import path from 'node:path'

import { packageRelativePaths } from './state-hash.ts'

import { describe, expect, it } from 'vitest'

describe('packageRelativePaths', () => {
	it.each([
		{
			title: 'windows two-level package: nested repository below it → relative to it',
			flavour: path.win32,
			prefix: 'a\\b',
			paths: ['a/b/vendor/x/', 'a/other/y/', 'c/'],
			expected: ['vendor/x/'],
		},
		{
			title: 'windows one-level package: nested repository below it → relative to it',
			flavour: path.win32,
			prefix: 'a',
			paths: ['a/vendor/x/', 'b/z/'],
			expected: ['vendor/x/'],
		},
		{
			title: 'windows root package: every nested repository kept',
			flavour: path.win32,
			prefix: '',
			paths: ['a/b/', 'c/'],
			expected: ['a/b/', 'c/'],
		},
		{
			title: 'windows sibling sharing the name start: dropped',
			flavour: path.win32,
			prefix: 'a\\b',
			paths: ['a/bc/x/', 'a/b/vendor/x/'],
			expected: ['vendor/x/'],
		},
		{
			title: 'posix two-level package: nested repository below it → relative to it',
			flavour: path.posix,
			prefix: 'a/b',
			paths: ['a/b/vendor/x/', 'a/other/y/', 'c/'],
			expected: ['vendor/x/'],
		},
		{
			title: 'posix root package: every nested repository kept',
			flavour: path.posix,
			prefix: '',
			paths: ['a/b/', 'c/'],
			expected: ['a/b/', 'c/'],
		},
		{
			title: 'posix sibling sharing the name start: dropped',
			flavour: path.posix,
			prefix: 'a/b',
			paths: ['a/bc/x/', 'a/b/vendor/x/'],
			expected: ['vendor/x/'],
		},
	])('$title', ({ flavour, prefix, paths, expected }) => {
		expect(packageRelativePaths({ prefix, paths, flavour })).toEqual(expected)
	})
})
