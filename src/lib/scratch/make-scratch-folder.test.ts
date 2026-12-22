import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { makeScratchFolder } from './make-scratch-folder.ts'
import { SCRATCH_MARKER_FILE } from './scratch.constants.ts'

import { describe, expect, it, vi } from 'vitest'

/**
 * While `fails` is on, a write of the marker file throws, and the folder it was written in is kept in `folder`; while
 * `removeFails` is on too, removing that folder throws. Every other write and remove is the real one.
 */
const markerWrite: { fails: boolean; removeFails: boolean; folder: string | undefined } = {
	fails: false,
	removeFails: false,
	folder: undefined,
}
const MARKER_WRITE_ERROR = 'disk full while writing the marker'
const REMOVE_ERROR = 'the folder whose marker failed cannot be removed'

vi.mock('node:fs', async function partialFs(original) {
	const actual = await original<typeof import('node:fs')>()
	return {
		...actual,
		writeFileSync: function writeFileSyncOrFail(...args: Parameters<typeof writeFileSync>) {
			if (markerWrite.fails && basename(String(args[0])) === SCRATCH_MARKER_FILE) {
				markerWrite.folder = dirname(String(args[0]))
				throw new Error(MARKER_WRITE_ERROR)
			}
			return actual.writeFileSync(...args)
		},
		rmSync: function rmSyncOrFail(...args: Parameters<typeof rmSync>) {
			if (markerWrite.removeFails && String(args[0]) === markerWrite.folder)
				throw new Error(REMOVE_ERROR)
			return actual.rmSync(...args)
		},
	}
})

/** Where a folder made under `root` sits, and whether its name starts with `purpose`. */
function placementOf(params: { root: string; purpose: string }): {
	parent: string
	prefixed: boolean
} {
	const folder = makeScratchFolder({
		purpose: params.purpose,
		env: { DIALECTE_SCRATCH: params.root },
	})
	return { parent: dirname(folder), prefixed: basename(folder).startsWith(params.purpose) }
}

/** The entries of `root` after two folders of one purpose were made in it. */
function entriesAfterTwo(root: string): string[] {
	const env = { DIALECTE_SCRATCH: root }
	makeScratchFolder({ purpose: 'dialecte-tdd-', env })
	makeScratchFolder({ purpose: 'dialecte-tdd-', env })
	return readdirSync(root)
}

/** The marker of a folder made now under `root`, its time read as within the call or not. */
function markerOfNewFolder(root: string): Record<string, unknown> {
	const before = Date.now()
	const folder = makeScratchFolder({ purpose: 'dialecte-tdd-', env: { DIALECTE_SCRATCH: root } })
	const after = Date.now()
	const file = join(folder, 'scratch.json')
	const marker = existsSync(file)
		? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>)
		: {}
	const startedAt = typeof marker.startedAt === 'string' ? Date.parse(marker.startedAt) : Number.NaN
	return {
		pid: marker.pid,
		startedInCall: startedAt >= before - 1000 && startedAt <= after,
		command: marker.command,
	}
}

describe('makeScratchFolder', () => {
	it('a missing root → made, the folder in it named with the purpose prefix', () => {
		const root = join(temporaryFolder('dialecte-scratch-make-'), 'missing', 'root')
		expect(placementOf({ root, purpose: 'dialecte-gate-scope-' })).toEqual({
			parent: root,
			prefixed: true,
		})
	})

	it('two folders of one purpose → two different folders', () => {
		expect(entriesAfterTwo(temporaryFolder('dialecte-scratch-make-'))).toHaveLength(2)
	})

	it('a folder made → its scratch.json names this process, the time it was made and the command line', () => {
		expect(markerOfNewFolder(temporaryFolder('dialecte-scratch-make-'))).toEqual({
			pid: process.pid,
			startedInCall: true,
			command: process.argv.slice(1).join(' '),
		})
	})

	it('a marker write that throws (writeFileSync fails for scratch.json only) -> no folder left, the error rethrown', () => {
		const root = temporaryFolder('dialecte-scratch-make-')
		markerWrite.fails = true
		let thrown: unknown
		try {
			makeScratchFolder({ purpose: 'dialecte-tdd-', env: { DIALECTE_SCRATCH: root } })
		} catch (error) {
			thrown = error
		} finally {
			markerWrite.fails = false
		}

		expect({
			message: thrown instanceof Error ? thrown.message : thrown,
			left: readdirSync(root),
		}).toEqual({
			message: MARKER_WRITE_ERROR,
			left: [],
		})
	})

	it('a marker write that throws and a removal of its folder that throws too (writeFileSync fails for the marker, rmSync for that folder) -> an AggregateError holding both errors, the marker error first', () => {
		const root = temporaryFolder('dialecte-scratch-make-')
		markerWrite.fails = true
		markerWrite.removeFails = true
		let thrown: unknown
		try {
			makeScratchFolder({ purpose: 'dialecte-tdd-', env: { DIALECTE_SCRATCH: root } })
		} catch (error) {
			thrown = error
		} finally {
			markerWrite.fails = false
			markerWrite.removeFails = false
			markerWrite.folder = undefined
		}

		expect({
			aggregate: thrown instanceof AggregateError,
			errors:
				thrown instanceof AggregateError
					? thrown.errors.map((error: unknown) => (error instanceof Error ? error.message : error))
					: thrown instanceof Error
						? thrown.message
						: thrown,
		}).toEqual({
			aggregate: true,
			errors: [MARKER_WRITE_ERROR, REMOVE_ERROR],
		})
	})
})
