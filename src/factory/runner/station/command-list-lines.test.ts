/** `commandListLinesOf`: the prompt lines of a station's list. Every line is written out here. */
import { commandListLinesOf } from './command-list-lines.ts'

import { describe, expect, it } from 'vitest'

import type { RunnableStation } from './station-run.types.ts'

const OPENING =
	'Commands that run without asking, one plain command per call (no pipes, quotes, redirects, && or ;): '

const REST =
	"Any other command waits for a person's answer or is refused: ask only for the commands you need. Read and search files with your file tools, not with a command."

describe("commandListLinesOf: a station's list -> its prompt lines", () => {
	it.each<{ name: string; station: RunnableStation; lines: string[] }>([
		{
			name: 'a list with git rules names every spelling and how to write a revision',
			station: 'reviewer',
			lines: [
				`${OPENING}pwd; ls [<path>]; git status [-- <path>]; git diff [<rev> [<rev>]] [-- <path>]; git log [--max-count=<n>] [<rev>] [-- <path>]; git show <rev>. Write a revision as main...HEAD (no ~, ^, @{} or -<n>).`,
				REST,
			],
		},
		{
			name: 'a list without git rules says nothing of revisions',
			station: 'test-writer',
			lines: [`${OPENING}pwd; ls [<path>].`, REST],
		},
	])('$name', ({ station, lines }) => {
		expect(commandListLinesOf({ station })).toEqual(lines)
	})
})
