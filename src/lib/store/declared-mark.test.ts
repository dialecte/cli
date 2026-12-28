/**
 * `declaredMarkOf`: a mark over the content of the lot file and the store's accept, revision and retirement lines. A
 * missing file is its own value; a file that cannot be read leaves no mark.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { LOT_FILE } from '../worktree/worktree.constants.ts'
import { declaredMarkOf } from './declared-mark.ts'
import { RETIREMENTS_FILE } from './retirements.constants.ts'
import { STORE_FILES } from './store.constants.ts'

import { describe, expect, it } from 'vitest'

type Place = { worktree: string; lotFolder: string }

const SHA256 = /^[0-9a-f]{64}$/

/** A worktree holding a lot file and a lot folder holding one line of each store file. */
function declaredPlace(): Place {
	const root = temporaryFolder('dialecte-mark-')
	const place = {
		worktree: join(root, 'worktree'),
		lotFolder: join(root, 'lot'),
	}
	write(filesOf(place).lot, '{}\n')
	for (const file of [filesOf(place).accepts, filesOf(place).revisions, filesOf(place).retirements])
		write(file, '{"at":"2026-11-12T10:00:00.000Z"}\n')
	return place
}

function filesOf(place: Place) {
	return {
		lot: join(place.worktree, LOT_FILE),
		accepts: join(place.lotFolder, STORE_FILES.accepts),
		revisions: join(place.lotFolder, STORE_FILES.revisions),
		retirements: join(place.lotFolder, RETIREMENTS_FILE),
	}
}

function write(path: string, text: string): void {
	mkdirSync(dirname(path), { recursive: true })
	writeFileSync(path, text)
}

/** The mark before and after `change`. */
function marksAround(change: (files: ReturnType<typeof filesOf>) => void) {
	const place = declaredPlace()
	const before = declaredMarkOf(place)
	change(filesOf(place))
	const after = declaredMarkOf(place)
	return { before, after }
}

function observed(change: (files: ReturnType<typeof filesOf>) => void) {
	const { before, after } = marksAround(change)
	return {
		marked: SHA256.test(before ?? ''),
		same: before === after,
		readable: after !== undefined,
	}
}

describe('declaredMarkOf', () => {
	it.each([
		{ label: 'nothing changes', same: true, change: () => undefined },
		{
			label: 'lot.json changes',
			same: false,
			change: (files: ReturnType<typeof filesOf>) => write(files.lot, '{"accept":[]}\n'),
		},
		{
			label: 'accepts.jsonl gets a line',
			same: false,
			change: (files: ReturnType<typeof filesOf>) => write(files.accepts, '{}\n{}\n'),
		},
		{
			label: 'revisions.jsonl gets a line',
			same: false,
			change: (files: ReturnType<typeof filesOf>) => write(files.revisions, '{}\n{}\n'),
		},
		{
			label: 'retirements.jsonl gets a line',
			same: false,
			change: (files: ReturnType<typeof filesOf>) => write(files.retirements, '{}\n{}\n'),
		},
		{
			label: 'lot.json is deleted',
			same: false,
			change: (files: ReturnType<typeof filesOf>) => rmSync(files.lot),
		},
		{
			label: 'accepts.jsonl is deleted',
			same: false,
			change: (files: ReturnType<typeof filesOf>) => rmSync(files.accepts),
		},
	])('$label → the mark stays: $same', ({ change, same }) => {
		let seen: unknown

		expect(() => {
			seen = observed(change)
		}).not.toThrow()

		expect(seen).toStrictEqual({ marked: true, same, readable: true })
	})

	it.each(['lot', 'accepts', 'revisions', 'retirements'] as const)(
		'the %s file is a folder → no mark',
		(name) => {
			let seen: unknown

			expect(() => {
				seen = observed((files) => {
					rmSync(files[name])
					mkdirSync(files[name])
				})
			}).not.toThrow()

			expect(seen).toStrictEqual({ marked: true, same: false, readable: false })
		},
	)
})
