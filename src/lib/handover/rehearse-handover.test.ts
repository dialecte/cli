/** Where `handover run --rehearse` makes its rehearsal folder and its hook's temporary folder. */
import { readFileSync, rmSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { hookFolderRoot } from '../scratch/scratch-root.ts'
import { machineScratchRoots, makeHookTemporaryFolder } from './rehearse-handover.ts'

import { describe, expect, it, vi } from 'vitest'

/** A rehearsal folder where the scratch root puts it in a workspace: a long path. */
function rehearsalFolderInWorkspace(): string {
	return join(
		temporaryFolder('dialecte-rehearsal-workspace-'),
		'.worktrees',
		'_scratch',
		'dialecte-rehearse-AbCdEf',
	)
}

/** The hook's temporary folder made for a rehearsal under `root`, read through `read`, then removed. */
function readHookFolder<T>(params: {
	root: string | null
	rehearsalFolder: string
	read: (folder: string) => T
}): T {
	const folder = makeHookTemporaryFolder(params)
	try {
		return params.read(folder)
	} finally {
		rmSync(folder, { recursive: true, force: true })
	}
}

describe('the rehearsal hook temporary folder', () => {
	it('a root of its own → a folder of its own directly in it, named dlt-hook-, marked with this process', () => {
		const root = temporaryFolder('dialecte-hook-root-')
		const seen = readHookFolder({
			root,
			rehearsalFolder: rehearsalFolderInWorkspace(),
			read: (folder) => ({
				parent: dirname(folder),
				name: basename(folder).startsWith('dlt-hook-'),
				pid: JSON.parse(readFileSync(join(folder, 'scratch.json'), 'utf8')).pid,
			}),
		})
		expect(seen).toEqual({ parent: root, name: true, pid: process.pid })
	})

	it('a root of its own → the folder is named dlt-hook- and six characters, nothing more', () => {
		const name = readHookFolder({
			root: temporaryFolder('dialecte-hook-root-'),
			rehearsalFolder: rehearsalFolderInWorkspace(),
			read: (folder) => basename(folder),
		})
		expect(name).toMatch(/^dlt-hook-.{6}$/)
	})

	it("no root → the rehearsal folder's .tmp", () => {
		const rehearsalFolder = rehearsalFolderInWorkspace()
		expect(readHookFolder({ root: null, rehearsalFolder, read: (folder) => folder })).toBe(
			join(rehearsalFolder, '.tmp'),
		)
	})
})

describe('the machine scratch roots', () => {
	it('DIALECTE_SCRATCH set → rehearsals made in it, the short POSIX root read as the former one', () => {
		const scratch = temporaryFolder('dialecte-rehearsal-scratch-')
		vi.stubEnv('DIALECTE_SCRATCH', scratch)
		try {
			expect(machineScratchRoots({ cwd: scratch })).toEqual({
				scratchRoot: scratch,
				formerScratchRoot: process.platform === 'win32' ? expect.any(String) : '/tmp',
				scratchFolderRoot: scratch,
			})
		} finally {
			vi.unstubAllEnvs()
		}
	})
})

describe('the hook folder root and the machine scratch roots', () => {
	// the resolver answers null on Windows, which is no root prune reads
	it.skipIf(process.platform === 'win32').each([
		{ name: 'unset', scratch: '' },
		{ name: 'a short absolute root', scratch: '/s/x' },
		{ name: 'an absolute root of 57 bytes', scratch: `/${'a'.repeat(56)}` },
		{ name: 'a relative root', scratch: 'scratch' },
	])(
		'DIALECTE_SCRATCH $name → the resolver answers one of the roots prune reads',
		({ scratch }) => {
			const cwd = temporaryFolder('dialecte-rehearsal-tie-')
			vi.stubEnv('DIALECTE_SCRATCH', scratch)
			try {
				expect(hookFolderRoot({ platform: process.platform, env: process.env })).toBeOneOf(
					Object.values(machineScratchRoots({ cwd })),
				)
			} finally {
				vi.unstubAllEnvs()
			}
		},
	)
})
