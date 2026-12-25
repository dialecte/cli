/**
 * The help of the four guarded commands names the guard (design SLF-1 section 2.6, row H2): `tdd`, `lot`, `handover`
 * and `gate` each print a note saying a cli started from a linked worktree of the cli repository never judges that
 * repository, and lot, handover and gate an exit-code line for that refusal (tdd has no exit-code lines).
 */
import { GATE_DEFINITION } from './definitions/gate.constants.ts'
import { HANDOVER_DEFINITION } from './definitions/handover.constants.ts'
import { LOT_DEFINITION } from './definitions/lot.constants.ts'
import { TDD_DEFINITION } from './definitions/tdd.constants.ts'
import { renderCommandSection } from './render-help.ts'

import { describe, expect, it } from 'vitest'

import type { CommandDefinition } from './command-map.types.ts'

/** The words every exit-code line of the guard holds, and no other exit-code line. */
const GUARD_WORDS = 'a worktree never judges its own repository'

const TDD_GUARD_NOTE =
	"self-judge - a worktree never judges its own repository, read after the cli floor: a cli started from a linked worktree of the cli repository runs nothing when a folder it reads is in a work tree of that same repository (exit 2, naming the worktree, the path it was started by and the main checkout's build to run, node <main>/dist/cli.js tdd …, on standard error; --json { schema, error, next: null }); an installed cli, the main checkout's sources or build, and a cli acting in another repository run; a linked worktree whose main checkout git cannot read runs nothing"

const LOT_GUARD_NOTE =
	"every verb - a worktree never judges its own repository, read after the cli floor (help aside): a cli started from a linked worktree of the cli repository runs nothing when a repository the invocation reaches is a work tree of that same repository (exit 2, naming the worktree, the path it was started by and the main checkout's build to run, node <main>/dist/cli.js lot …; --json { schema, error, next: null }); an installed cli, the main checkout's sources or build, and a cli acting in another repository run; a linked worktree whose main checkout git cannot read runs nothing"

const HANDOVER_GUARD_NOTE =
	"self-judge - a worktree never judges its own repository, read after the cli floor: a cli started from a linked worktree of the cli repository runs nothing when a folder it reads is in a work tree of that same repository (exit 2, naming the worktree, the path it was started by and the main checkout's build to run, node <main>/dist/cli.js handover …, on standard error; --json { schema, error, next: null }); an installed cli, the main checkout's sources or build, and a cli acting in another repository run; a linked worktree whose main checkout git cannot read runs nothing"

const GATE_GUARD_NOTE =
	"self-judge - a worktree never judges its own repository, read first in every mode (--hook and --commit-msg included): a cli started from a linked worktree of the cli repository runs no step when the current folder is in a work tree of that same repository (exit 2, naming the worktree, the path it was started by and the main checkout's build to run, node <main>/dist/cli.js gate …, on standard error; --json { schema, error, next: null }); an installed cli, the main checkout's sources or build, and a cli acting in another repository run; a linked worktree whose main checkout git cannot read runs nothing"

const VERB_GUARD_EXIT_LINE =
	'2  every verb: the cli runs from a linked worktree of the cli repository and the invocation reaches a work tree of that same repository (a worktree never judges its own repository); nothing done'

const GATE_GUARD_EXIT_LINE =
	'2  the cli runs from a linked worktree of the cli repository and the current folder is in a work tree of that same repository (a worktree never judges its own repository); no step run'

/** The printed help of `definition` with its wrapped note lines joined back into one line of words. */
function unwrappedSectionOf(params: { definition: CommandDefinition }): string {
	return renderCommandSection(params.definition)
		.split('\n')
		.map(function trimmed(line) {
			return line.trim()
		})
		.join(' ')
}

/** The exit-code lines of the guard in the printed help of `definition`, as printed without their indent. */
function guardExitLinesOf(params: { definition: CommandDefinition }): string[] {
	return renderCommandSection(params.definition)
		.split('\n')
		.map(function trimmed(line) {
			return line.trim()
		})
		.filter(function isGuardExitLine(line) {
			return line.startsWith('2  ') && line.includes(GUARD_WORDS)
		})
}

describe('the help of the four guarded commands names the guard (H2)', () => {
	it.each([
		{ command: 'tdd', definition: TDD_DEFINITION, note: TDD_GUARD_NOTE, exitLines: [] },
		{
			command: 'lot',
			definition: LOT_DEFINITION,
			note: LOT_GUARD_NOTE,
			exitLines: [VERB_GUARD_EXIT_LINE],
		},
		{
			command: 'handover',
			definition: HANDOVER_DEFINITION,
			note: HANDOVER_GUARD_NOTE,
			exitLines: [VERB_GUARD_EXIT_LINE],
		},
		{
			command: 'gate',
			definition: GATE_DEFINITION,
			note: GATE_GUARD_NOTE,
			exitLines: [GATE_GUARD_EXIT_LINE],
		},
	])(
		'$command --help holds the guard note in its notes and its guard exit-code lines',
		({ definition, note, exitLines }) => {
			expect({
				inNotes: (definition.entry.notes ?? []).includes(note),
				printed: unwrappedSectionOf({ definition }).includes(note),
				exitLines: guardExitLinesOf({ definition }),
			}).toEqual({ inNotes: true, printed: true, exitLines })
		},
	)
})
