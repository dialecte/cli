/** The gate help's sequence line says what a run that cannot be numbered exits, and what a commit hook keeps. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { COMMAND_MAP } from './command-map.constants.ts'

import { describe, expect, it } from 'vitest'

const SEQUENCE_NOTE_START = 'every gate record '
const OLD_CLAUSE = '(before its steps: nothing run)'
const EXIT_SENTENCE = "it exits 1 (a commit hook keeps its steps' exit)"

/** The text with every run of white space made one space (the generated doc wraps its lines). */
function flattened(text: string): string {
	return text.replace(/\s+/g, ' ')
}

describe('the gate sequence line of the gate help', () => {
	it("HT-1: the gate help line and doc/commands/gate.md say it exits 1 (a commit hook keeps its steps' exit)", () => {
		const note = (COMMAND_MAP.gate.notes ?? []).find((line) => line.startsWith(SEQUENCE_NOTE_START))
		const doc = readFileSync(join(import.meta.dirname, '../../../doc/commands/gate.md'), 'utf8')

		expect({
			help: note?.includes(EXIT_SENTENCE),
			doc: flattened(doc).includes(EXIT_SENTENCE),
			helpOld: note?.includes(OLD_CLAUSE),
			docOld: flattened(doc).includes(OLD_CLAUSE),
		}).toEqual({ help: true, doc: true, helpOld: false, docOld: false })
	})
})
