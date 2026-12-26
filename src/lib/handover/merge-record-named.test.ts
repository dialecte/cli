/** A hand-over's merges.json or lots.json that is not JSON is named by its path, never by its text. */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { errorTextOf } from '../error-reason.ts'
import { HANDOVER_FILES } from './handover.constants.ts'
import { readHandoverFolder } from './read-handover-folder.ts'
import { readLotsFile } from './read-lots-file.ts'

import { describe, expect, it } from 'vitest'

const LOTS_FILE = JSON.stringify({
	repository: '.',
	branch: 'main',
	head: 'abcdef1',
	lots: [{ paths: ['src/'], message: 'feat: one' }],
})

/** A hand-over folder whose lots.json parses and whose merges.json holds `merges`. */
function handoverWithMerges(params: { merges: string }): string {
	const folder = temporaryFolder('dialecte-merge-record-')
	writeFileSync(join(folder, HANDOVER_FILES.lots), LOTS_FILE)
	for (const name of [
		HANDOVER_FILES.files,
		HANDOVER_FILES.hashes,
		HANDOVER_FILES.deleted,
		HANDOVER_FILES.lotsHash,
	])
		writeFileSync(join(folder, name), '')
	writeFileSync(join(folder, HANDOVER_FILES.merges), params.merges)
	return folder
}

/** What reading the folder tells, its path written `<folder>`. */
function toldOfMerges(params: { merges: string }): unknown {
	const folder = handoverWithMerges(params)
	try {
		return readHandoverFolder(folder)
	} catch (error) {
		return errorTextOf(error).replaceAll(folder, '<folder>')
	}
}

/** What reading a lots.json holding `text` answers, its folder written `<folder>`. */
function toldOfLots(params: { text: string }): unknown {
	const folder = temporaryFolder('dialecte-lots-record-')
	const path = join(folder, HANDOVER_FILES.lots)
	writeFileSync(path, params.text)
	const told = readLotsFile(path)
	return typeof told === 'string' ? told.replaceAll(folder, '<folder>') : told
}

describe('a hand-over record that is not JSON', () => {
	it.each([
		{
			row: 'W1: merges.json → its path',
			observe: () => toldOfMerges({ merges: 'FAKE-VALUE' }),
			expected: '<folder>/merges.json cannot be read: it is not JSON',
		},
		{
			row: 'W2: an empty merges.json → the same',
			observe: () => toldOfMerges({ merges: '' }),
			expected: '<folder>/merges.json cannot be read: it is not JSON',
		},
		{
			row: 'W4: lots.json → its path alone',
			observe: () => toldOfLots({ text: 'FAKE-VALUE' }),
			expected: '<folder>/lots.json is not JSON',
		},
		{
			row: 'W5: lots.json with a fault the parser places → its path and the position',
			observe: () => toldOfLots({ text: '{"repository": "x",\n "branch": "y" "FAKE-VALUE"}' }),
			expected:
				'<folder>/lots.json is not JSON (JSON syntax error at position 35 (line 2 column 16))',
		},
	])('$row', function (row) {
		expect(row.observe()).toEqual(row.expected)
	})
})
