/** `heldDeclaredHighOf`: the base's globs, each checkout's file, the snapshot, each glob once; it starts no process (RCL-1 step 2). */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { heldDeclaredHighOf } from './held-declared-high.ts'

import { describe, expect, it } from 'vitest'

/** A `package.json` declaring `globs` high. */
function manifestOf(globs: string[]): string {
	return `${JSON.stringify({ name: 'demo-package', dialecte: { risk: { high: globs } } })}\n`
}

/** A folder holding a `package.json` that declares `globs` high, outside any repository. */
function checkoutDeclaring(globs: string[]): string {
	const folder = temporaryFolder('dialecte-held-')
	mkdirSync(folder, { recursive: true })
	writeFileSync(join(folder, 'package.json'), manifestOf(globs))
	return folder
}

describe('heldDeclaredHighOf', () => {
	it('H-1: base globs, two checkouts and a snapshot declaring overlapping globs -> the base first, then the checkouts, then the snapshot, each glob once; no base given -> the checkouts then the snapshot', () => {
		expect(
			heldDeclaredHighOf({
				base: ['src/a/**', 'src/e/**'],
				checkouts: [
					checkoutDeclaring(['src/a/**', 'src/b/**']),
					checkoutDeclaring(['src/b/**', 'src/c/**']),
				],
				snapshot: ['src/c/**', 'src/d/**'],
			}),
		).toEqual(['src/a/**', 'src/e/**', 'src/b/**', 'src/c/**', 'src/d/**'])
		expect(
			heldDeclaredHighOf({
				checkouts: [checkoutDeclaring(['src/a/**']), checkoutDeclaring(['src/b/**'])],
				snapshot: ['src/c/**'],
			}),
		).toEqual(['src/a/**', 'src/b/**', 'src/c/**'])
	})
})
