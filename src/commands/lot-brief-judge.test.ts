/** `judgeNewBrief`: one new brief judged against the stored one, with the scope and committed paths given to it. */
import { briefWith, createBriefWorkspace } from '../../test/brief-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { judgeNewBrief } from './lot-brief-judge.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CommittedRead, JudgedBrief, ScopeRead } from './lot-brief-judge.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const LOT = '0001-repo-x'

type Entry = { paths: string[]; message: string }

const FIRST: Entry = { paths: ['src/x.ts'], message: 'feat: x' }
const SECOND: Entry = { paths: ['src/y.ts'], message: 'feat: y' }
const THIRD: Entry = { paths: ['src/z.ts'], message: 'feat: z' }
const STORED = [FIRST, SECOND, THIRD]

function withPath(params: { entry: Entry; path: string }): Entry {
	return { ...params.entry, paths: [...params.entry.paths, params.path] }
}

const IN_SCOPE: ScopeRead = { entries: ['src/'] }
const NOTHING_COMMITTED: CommittedRead = { paths: [] }
const X_COMMITTED: CommittedRead = { paths: ['src/x.ts'] }

type Row = {
	label: string
	changes: Record<string, unknown>
	scope: ScopeRead
	committed: CommittedRead
	ids: string[]
	judged: object
	reads: string[]
}

const ROWS: Row[] = [
	{
		label: 'a path covered only by the scope given to it -> placed',
		changes: { lots: [FIRST, withPath({ entry: SECOND, path: 'docs/a.md' }), THIRD] },
		scope: { entries: ['src/', 'docs/'] },
		committed: X_COMMITTED,
		judged: {
			lots: [FIRST, withPath({ entry: SECOND, path: 'docs/a.md' }), THIRD],
			moves: [{ path: 'docs/a.md', from: undefined, to: 1 }],
		},
		ids: [],
		reads: ['scope', 'committed'],
	},
	{
		label: 'a path outside the scope given to it -> refused before the committed paths are read',
		changes: { lots: [FIRST, withPath({ entry: SECOND, path: 'docs/a.md' }), THIRD] },
		scope: IN_SCOPE,
		committed: X_COMMITTED,
		judged: {
			refusal: `docs/a.md lies outside the scope of ${LOT}: lot scope ${LOT} --add docs/a.md --by <person or orchestrator> --reason <why>, then lot brief again`,
		},
		ids: [],
		reads: ['scope'],
	},
	{
		label: 'scope lines that do not read -> refused with their count',
		changes: { lots: [FIRST, withPath({ entry: SECOND, path: 'src/v.ts' }), THIRD] },
		scope: { unreadable: 2 },
		committed: X_COMMITTED,
		judged: {
			refusal: `${LOT}: its scope-changes.jsonl holds 2 line(s) that do not read, so no move is judged; dialecte lot status ${LOT} says how`,
		},
		ids: [],
		reads: ['scope'],
	},
	{
		label: 'committed paths that cannot be read -> refused with the reason',
		changes: { lots: [FIRST, withPath({ entry: SECOND, path: 'src/v.ts' }), THIRD] },
		scope: IN_SCOPE,
		committed: { failure: 'the lot names no worktree' },
		judged: {
			refusal: `${LOT}: its committed paths cannot be read, so no move is judged: the lot names no worktree`,
		},
		ids: [],
		reads: ['scope', 'committed'],
	},
	{
		label: 'an entry appended while a committed path is in no entry -> refused',
		changes: { lots: [...STORED, { paths: ['src/v.ts'], message: 'feat: v' }] },
		scope: IN_SCOPE,
		committed: { paths: ['src/w.ts'] },
		judged: {
			refusal:
				'src/w.ts is committed in no entry: place it into entry 3, the last existing one, before an entry is appended',
		},
		ids: [],
		reads: ['scope', 'committed'],
	},
	{
		label: 'a committed path moved to another entry -> refused',
		changes: {
			lots: [
				{ ...FIRST, paths: ['src/u.ts'] },
				withPath({ entry: SECOND, path: 'src/x.ts' }),
				THIRD,
			],
		},
		scope: IN_SCOPE,
		committed: X_COMMITTED,
		judged: {
			refusal:
				'src/x.ts is committed under entry 1: a committed path keeps its entry, it cannot go to entry 2',
		},
		ids: [],
		reads: ['scope', 'committed'],
	},
	{
		label: 'a path placed into an entry that owns committed work -> refused',
		changes: { lots: [withPath({ entry: FIRST, path: 'src/v.ts' }), SECOND, THIRD] },
		scope: IN_SCOPE,
		committed: X_COMMITTED,
		judged: {
			refusal:
				'entry 1 owns committed work: src/v.ts, not committed, cannot move into or out of it; place it into an open entry or append one',
		},
		ids: [],
		reads: ['scope', 'committed'],
	},
	{
		label: 'a text edit -> judged with no move, neither read made',
		changes: { summary: 'A second text.' },
		scope: IN_SCOPE,
		committed: NOTHING_COMMITTED,
		judged: { lots: STORED, moves: [] },
		ids: [],
		reads: [],
	},
	{
		label: 'a field fault beside a move outside the scope -> the field fault, neither read made',
		changes: {
			sections: [{ heading: '## Deviations', text: 'One pass kept.' }],
			lots: [FIRST, withPath({ entry: SECOND, path: 'docs/a.md' }), THIRD],
		},
		scope: IN_SCOPE,
		committed: NOTHING_COMMITTED,
		judged: {
			refusal:
				'sections[0].heading must be one non-empty line of at most 120 characters, without a leading #',
		},
		ids: [],
		reads: [],
	},
	{
		label: 'a commit title holding a link -> refused',
		changes: {
			lots: [FIRST, { ...SECOND, message: 'feat: see https://example.com/notes' }, THIRD],
		},
		scope: IN_SCOPE,
		committed: NOTHING_COMMITTED,
		judged: { refusal: 'lots[1].message holds a path or a link' },
		ids: [],
		reads: [],
	},
	{
		label: 'a commit title holding a plan entry id it is given -> refused',
		changes: { lots: [FIRST, { ...SECOND, message: 'feat: SUB1 answers' }, THIRD] },
		scope: IN_SCOPE,
		committed: NOTHING_COMMITTED,
		ids: ['SUB1'],
		judged: { refusal: 'lots[1].message holds a plan entry id' },
		reads: [],
	},
]

/** The judged brief as a row compares it: its refusal, else its entries and moves. */
function comparedOf(judged: JudgedBrief): object {
	return 'refusal' in judged ? judged : { lots: judged.brief.lots, moves: judged.moves }
}

describe('judgeNewBrief', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$label', ({ changes, scope, committed, ids, judged, reads }) => {
		const root = createBriefWorkspace().repository
		const old = briefWith({ scope: ['src/'], lots: STORED })
		const made: string[] = []

		expect({
			judged: comparedOf(
				judgeNewBrief({
					lot: LOT,
					old,
					next: { ...old, ...changes },
					root,
					ids: new Set(ids),
					scope: () => {
						made.push('scope')
						return scope
					},
					committed: () => {
						made.push('committed')
						return committed
					},
				}),
			),
			reads: made,
		}).toEqual({ judged, reads })
	})
})
