/**
 * `doc/commands/surface.json`: the command and station lists, written beside the reference pages and checked as data.
 * @guard
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import { STATIONS } from '../stations/station-agents.constants.ts'
import { checkReferencePages, writeReferencePages } from './command-reference.ts'
import { commandSurfaceOf } from './command-surface.ts'
import { allRenamedWords } from './renamed-answer.ts'
import { listedCommands } from './render-help.ts'

import { afterEach, describe, expect, it } from 'vitest'

const PACKAGE_ROOT = resolve(import.meta.dirname, '..', '..', '..')
const SURFACE_FILE = 'doc/commands/surface.json'

const folders: string[] = []

/** A folder of its own for a test: the pages written there by the real map. */
function packageWithPages(): string {
	const root = mkdtempSync(join(tmpdir(), 'dialecte-surface-'))
	folders.push(root)
	writeFileSync(join(root, '.oxfmtrc.json'), readFileSync(join(PACKAGE_ROOT, '.oxfmtrc.json')))
	writeReferencePages({ root })
	return root
}

/** What the file holds for the map and the station table as they are. */
function listsOfTheMap() {
	return {
		commands: listedCommands().map(commandSurfaceOf),
		renamed: allRenamedWords(),
		stations: STATIONS.map(({ name, tier, access }) => ({ name, tier, access })),
	}
}

function removeFile(path: string): void {
	rmSync(path, { force: true })
}

function writeWithAFlagEdited(path: string): void {
	const lists = listsOfTheMap()
	const [first, ...rest] = lists.commands
	const commands = [{ ...first, flags: [...first.flags, '--edited'] }, ...rest]
	writeFileSync(path, JSON.stringify({ ...lists, commands }, null, '\t'))
}

function writeWithATierEdited(path: string): void {
	const lists = listsOfTheMap()
	const [first, ...rest] = lists.stations
	const stations = [{ ...first, tier: 'edited' }, ...rest]
	writeFileSync(path, JSON.stringify({ ...lists, stations }, null, '\t'))
}

function writeWithARenamedFormEdited(path: string): void {
	const lists = listsOfTheMap()
	const [first, ...rest] = lists.renamed
	const renamed = [{ ...first, new: 'lot edited' }, ...rest]
	writeFileSync(path, JSON.stringify({ ...lists, renamed }, null, '\t'))
}

function writeNotJson(path: string): void {
	writeFileSync(path, '{ not json')
}

function writeReformatted(path: string): void {
	writeFileSync(path, JSON.stringify(listsOfTheMap()))
}

afterEach(() => {
	for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

describe('the command lists file', () => {
	it('writing the reference writes the map lists and the stations', () => {
		const path = join(packageWithPages(), SURFACE_FILE)

		const written = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined

		expect(written).toEqual(listsOfTheMap())
	})

	it.each([
		{ name: 'file missing', edit: removeFile, faults: [{ path: SURFACE_FILE, kind: 'missing' }] },
		{
			name: 'one flag edited',
			edit: writeWithAFlagEdited,
			faults: [{ path: SURFACE_FILE, kind: 'stale' }],
		},
		{
			name: 'one tier edited',
			edit: writeWithATierEdited,
			faults: [{ path: SURFACE_FILE, kind: 'stale' }],
		},
		{
			name: 'one renamed edited',
			edit: writeWithARenamedFormEdited,
			faults: [{ path: SURFACE_FILE, kind: 'stale' }],
		},
		{ name: 'file not JSON', edit: writeNotJson, faults: [{ path: SURFACE_FILE, kind: 'stale' }] },
		{ name: 'reformatted only', edit: writeReformatted, faults: [] },
	])('$name → the check answers its faults', ({ edit, faults }) => {
		const root = packageWithPages()
		edit(join(root, SURFACE_FILE))

		expect(checkReferencePages({ root }).faults).toEqual(faults)
	})
})
