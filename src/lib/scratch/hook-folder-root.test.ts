/** The folder a rehearsal hook's temporary folder is made in: the pure resolver and the socket contract. */
import { HOOK_TEMPORARY_FOLDER_PREFIX } from '../handover/handover.constants.ts'
import { hookFolderRoot } from './scratch-root.ts'
import {
	LONGEST_TOOL_SOCKET_SUFFIX,
	POSIX_HOOK_FOLDER_ROOT,
	SOCKET_PATH_LIMIT,
	TEMPORARY_SUFFIX_LENGTH,
} from './scratch.constants.ts'

import { describe, expect, it } from 'vitest'

const ROOT_56_BYTES = `/${'a'.repeat(55)}`
const ROOT_57_BYTES = `/${'a'.repeat(56)}`
const ROOT_57_BYTES_28_ACCENTS = `/${'é'.repeat(28)}`

describe('the hook folder root', () => {
	it.each([
		{ name: 'darwin, unset', platform: 'darwin', env: {}, expected: '/tmp' },
		{ name: 'linux, unset', platform: 'linux', env: {}, expected: '/tmp' },
		{ name: 'linux, /s/x', platform: 'linux', env: { DIALECTE_SCRATCH: '/s/x' }, expected: '/s/x' },
		{
			name: 'darwin, an absolute root of 56 bytes',
			platform: 'darwin',
			env: { DIALECTE_SCRATCH: ROOT_56_BYTES },
			expected: ROOT_56_BYTES,
		},
		{
			name: 'darwin, an absolute root of 57 bytes',
			platform: 'darwin',
			env: { DIALECTE_SCRATCH: ROOT_57_BYTES },
			expected: '/tmp',
		},
		{
			name: 'darwin, 29 characters of 57 bytes',
			platform: 'darwin',
			env: { DIALECTE_SCRATCH: ROOT_57_BYTES_28_ACCENTS },
			expected: '/tmp',
		},
		{
			name: 'linux, a relative root',
			platform: 'linux',
			env: { DIALECTE_SCRATCH: 'scratch' },
			expected: '/tmp',
		},
		{
			name: 'linux, an empty root',
			platform: 'linux',
			env: { DIALECTE_SCRATCH: '' },
			expected: '/tmp',
		},
		{ name: 'win32, unset', platform: 'win32', env: {}, expected: null },
		{
			name: 'win32, set',
			platform: 'win32',
			env: { DIALECTE_SCRATCH: '/s/x' },
			expected: null,
		},
	] as const)('$name → $expected', ({ platform, env, expected }) => {
		expect(hookFolderRoot({ platform, env })).toBe(expected)
	})
})

describe('the hook folder root socket contract', () => {
	it('the default root, a hook folder and the longest tool socket stay under the socket path limit', () => {
		const hookFolder = `${POSIX_HOOK_FOLDER_ROOT}/${HOOK_TEMPORARY_FOLDER_PREFIX}${'X'.repeat(TEMPORARY_SUFFIX_LENGTH)}`
		expect(
			Buffer.byteLength(`${hookFolder}${LONGEST_TOOL_SOCKET_SUFFIX}`) < SOCKET_PATH_LIMIT,
		).toBe(true)
	})
})
