/**
 * The command map and the generated doc name the merge path of `lot land` and the holds that run again after a move.
 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { COMMAND_MAP } from '../command-map/command-map.constants.ts'
import { checkReferencePages } from '../command-map/command-reference.ts'

import { describe, expect, it } from 'vitest'

const PACKAGE_ROOT = resolve(import.meta.dirname, '..', '..', '..')

const LOT_PAGE = 'doc/commands/lot.md'

const LANDING_PHRASE =
	'rebased onto origin/<base> when behind, or, for a lot that holds a merge, origin/<base> merged into it (a conflict undone and named, nothing pushed)'
const STACK_PHRASE =
	"a lot that holds a merge is merged, never rebased: its parent's newest tip merged into it, a merged parent's commits kept and origin/<base> merged into it when behind, the host's rewrite merged into it when the lot holds commits beyond the head it last pushed (else it is reset onto the rewrite)"
const HOLDS_PHRASE =
	"run again on the commits each merge or rebase of the landing writes (a merge's own commit, a rebase's replayed commits): a refusal undoes every move (git reset --keep to the head the landing started from), nothing pushed"
const OLD_CLAUSE = 'rebased onto origin/<base> when behind (a conflict undone'

/** The `land` lines among the `lot` command's notes in the command map. */
function landLines(): string[] {
	return (COMMAND_MAP.lot.notes ?? []).filter((line) => line.startsWith('land - '))
}

/** The page's text with its line breaks and the indent of its wrapped lines folded into single spaces. */
function lotPageText(): string {
	return readFileSync(join(PACKAGE_ROOT, LOT_PAGE), 'utf8').replace(/\s+/g, ' ')
}

describe('the land lines name the merge path and the holds after a move', () => {
	it.each([
		['2.6 landing: the merge path of a lot holding a merge', LANDING_PHRASE],
		['2.6 stack: a lot holding a merge is merged, never rebased', STACK_PHRASE],
		['2.6 holds: the commit holds run again on the commits a move writes', HOLDS_PHRASE],
	])('%s -> in the command map land lines and in doc/commands/lot.md', (_name, phrase) => {
		expect({
			map: landLines().some((line) => line.includes(phrase)),
			doc: lotPageText().includes(phrase),
		}).toEqual({ map: true, doc: true })
	})

	it('2.6 the old landing clause is gone -> in no land line and not in doc/commands/lot.md', () => {
		expect({
			map: landLines().some((line) => line.includes(OLD_CLAUSE)),
			doc: lotPageText().includes(OLD_CLAUSE),
		}).toEqual({ map: false, doc: false })
	})

	it('2.6 doc/commands/lot.md -> equals what the command map generates', () => {
		expect(
			checkReferencePages({ root: PACKAGE_ROOT }).faults.filter((fault) => fault.path === LOT_PAGE),
		).toEqual([])
	})
})
