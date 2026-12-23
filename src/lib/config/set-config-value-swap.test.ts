/** The writer's local layer: a file swapped for a link after the up-front checks is replaced, never written through. */
import { lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { setConfigValue } from './set-config-value.ts'

import { describe, expect, it, vi } from 'vitest'

import type { PathOrFileDescriptor } from 'node:fs'

/** The path to swap for a link, and the link's target; set by the case before the writer runs. */
const swap: { file?: string; decoy?: string; swapped: boolean } = { swapped: false }

vi.mock('node:fs', async (importActual) => {
	const actual = await importActual<typeof import('node:fs')>()
	return {
		...actual,
		// The swap follows the first read of the file (the reader's, after the link check), inside the window.
		readFileSync: ((path: PathOrFileDescriptor, ...rest: unknown[]) => {
			const text = (actual.readFileSync as (...args: unknown[]) => unknown)(path, ...rest)
			if (swap.file !== undefined && path === swap.file && !swap.swapped) {
				swap.swapped = true
				actual.rmSync(swap.file)
				actual.symlinkSync(swap.decoy as string, swap.file)
			}
			return text
		}) as typeof actual.readFileSync,
	}
})

describe(
	'setConfigValue, local file swapped for a link after the checks',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.skipIf(process.platform === 'win32')(
			'replaces the link itself: the decoy keeps its bytes, the local path is a regular file with the value',
			() => {
				const folder = temporaryFolder('dialecte-config-swap-')
				const decoyText = 'schema: 1\neditor: decoy\nother: from-decoy\n'
				writeFiles({
					root: folder,
					files: { '.dialecterc.local': 'schema: 1\neditor: vim\n', 'decoy.yml': decoyText },
				})
				const file = join(folder, '.dialecterc.local')
				const decoy = join(folder, 'decoy.yml')
				Object.assign(swap, { file, decoy, swapped: false })

				let outcome: unknown
				try {
					outcome = setConfigValue({ file, layer: 'local', path: 'editor', value: 'zed' })
				} finally {
					swap.file = undefined
				}
				expect(swap.swapped).toBe(true)

				expect(outcome).toEqual({ written: true })
				expect(readFileSync(decoy, 'utf8')).toBe(decoyText)
				expect(lstatSync(file).isSymbolicLink()).toBe(false)
				// One read: the bytes judged are the bytes edited, so the decoy's content never reaches the written file.
				expect(readFileSync(file, 'utf8')).toBe('schema: 1\neditor: zed\n')
			},
		)
	},
)
