/** `lot brief`: what one call answers and leaves stored, unchanged by the move of its judge and its writer. */
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { PLAN_HEADING, VALID_BRIEF } from '../../test/brief-workspace.constants.ts'
import {
	ADDED_PATH,
	ENTRY_ONE_COMMITTED,
	ENTRY_ONE_LOT,
	IN_FLIGHT_LOT,
	R1_MOVED,
	X_FILE_ENTRY,
} from '../../test/lot-brief-move.constants.ts'
import { movableLot, unbornHeadOf, unreadScopeOf } from '../../test/lot-brief-move.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { changeRequestLot } from '../../test/lot-describe.ts'
import { planEntryOf, writeMarkedPlan } from '../../test/plan-block.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { recordBrief, transitionOf } from '../../test/store-records.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { wiringPlanOf, wiringRowOf, wiringSectionOf } from '../../test/wiring-fixtures.ts'
import { readTransitions } from '../lib/store/transitions.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ChangeRequestLot } from '../../test/lot-describe.types.ts'
import type { Transition } from '../lib/store/store.types.ts'

const between = vi.hoisted(() => ({ run: undefined as undefined | (() => void) }))

vi.mock('../lib/wiring/wiring-reads.ts', async function interleavedWiring(importOriginal) {
	const actual = await importOriginal<typeof import('../lib/wiring/wiring-reads.ts')>()
	return {
		...actual,
		wiringBriefChangeOf: function judgeThenInterleave(
			params: Parameters<typeof actual.wiringBriefChangeOf>[0],
		) {
			const change = actual.wiringBriefChangeOf(params)
			const run = between.run
			between.run = undefined
			run?.()
			return change
		},
	}
})

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Row = {
	label: string
	later: Transition[]
	changes: Record<string, unknown>
	exitCode: number
	output: (lotFolder: string) => string
}

const ROWS: Row[] = [
	{
		label: 'a transition that cannot be written -> its refusal line, the brief as before',
		later: [transitionOf({ seq: 999_999 })],
		changes: { summary: 'X answers one, now.' },
		exitCode: 1,
		output: (lotFolder) =>
			`lot brief: its transition cannot be written: the lot ${lotFolder} holds transition 999,999: a transition 1,000,000 is refused: nothing written`,
	},
]

describe('dialecte lot brief, unchanged', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$label', ({ later, changes, exitCode, output }) => {
		const lot = changeRequestLot({ later })
		const briefPath = join(lot.lotFolder, 'brief.json')
		const before = readFileSync(briefPath, 'utf8')
		const transitions = readTransitions({ lotFolder: lot.lotFolder })
		const from = join(temporaryFolder('dialecte-new-brief-'), 'brief.json')
		writeFileSync(from, JSON.stringify({ ...(JSON.parse(before) as object), ...changes }))

		const result = runLot({
			cwd: lot.workspace.repository,
			argv: ['brief', LOT_NAME, '--from', from, '--by', 'person-a', '--reason', 'the case'],
		})

		expect({
			result,
			stored: readFileSync(briefPath, 'utf8'),
			transitions: readTransitions({ lotFolder: lot.lotFolder }),
			pending: existsSync(`${briefPath}.next`),
		}).toEqual({
			result: { exitCode, output: output(lot.lotFolder) },
			stored: before,
			transitions,
			pending: false,
		})
	})
})

type Brief = { lots: { paths: string[]; message: string }[] } & Record<string, unknown>
type Texts = { before: string; next: string; meanwhile: string }

type CallRow = {
	label: string
	lot: () => ChangeRequestLot
	changes: (stored: Brief) => Record<string, unknown>
	by: string
	cwd: (lot: ChangeRequestLot) => string
	from: (path: string) => string
	meanwhile: (lot: ChangeRequestLot, text: string) => void
	exitCode: number
	output: (lot: ChangeRequestLot) => string
	leaves: (texts: Texts) => { stored: string; links: [string, string][] }
}

const oneEntryLot = damagedLot(() => {}) // one committed entry, undamaged
const AS_SESSION = { by: 'lot-session', cwd: (lot: ChangeRequestLot) => lot.worktree }

function callRow(row: Partial<CallRow> & Pick<CallRow, 'label' | 'changes' | 'output'>): CallRow {
	return {
		lot: () => changeRequestLot(),
		by: 'person-a',
		cwd: (lot) => lot.workspace.repository,
		from: (path) => path,
		meanwhile: () => {},
		exitCode: 1,
		leaves: ({ before }) => ({ stored: before, links: [] }),
		...row,
	}
}
function written({ before, next }: Texts): ReturnType<CallRow['leaves']> {
	return { stored: next, links: [[before, next]] }
}
const SUMMARY = { summary: 'X answers one, now.' }
const MOVED = { lots: R1_MOVED }
function behaviourOf(text: string): (stored: Brief) => Record<string, unknown> {
	return (stored) => ({ steps: [{ ...(stored.steps as object[])[0], behaviours: [text] }] })
}
const linkBehaviour = behaviourOf('see https://example.com/x -> one')
function markPlan(lot: ChangeRequestLot): void {
	const lots = [planEntryOf({ id: 'SUB1', branch: String(VALID_BRIEF.branch) })]
	writeMarkedPlan({ briefFolder: lot.workspace.briefFolder, file: 'lot-plan.md', lots })
}
const badSection = { sections: [{ heading: '## Deviations', text: 'One pass kept.' }] }
const COMMITTED_MOVED = [
	X_FILE_ENTRY,
	{ ...R1_MOVED[1], paths: ['src/y.ts', 'changes/x.md'] },
	R1_MOVED[2],
]
function line(bare: string): string {
	return `lot brief: ${bare}: nothing written`
}
function rewritten(fields: string): string {
	return `lot brief: ${LOT_NAME} rewritten (${fields}) by person-a`
}
function committedUnread(reason: string): string {
	return line(`${LOT_NAME}: its committed paths cannot be read, so no move is judged: ${reason}`)
}
function dropWorktree(lot: ChangeRequestLot): void {
	const path = join(lot.lotFolder, 'identity.json')
	const identity = JSON.parse(readFileSync(path, 'utf8')) as object
	rmSync(path, { force: true })
	writeFileSync(path, JSON.stringify({ ...identity, worktree: null }))
}
function damagedLot(damage: (lot: ChangeRequestLot) => void): () => ChangeRequestLot {
	return () => {
		const lot = movableLot(ENTRY_ONE_LOT)
		damage(lot)
		return lot
	}
}

function wiredLot(): ChangeRequestLot {
	const lot = changeRequestLot({
		brief: {
			lots: ENTRY_ONE_COMMITTED,
			steps: [
				{ title: 'x answers', spec: PLAN_HEADING, behaviours: ['a call -> `subscribe` answers'] },
			],
		},
	})
	chmodSync(join(lot.lotFolder, 'plan.md'), 0o644)
	writeFileSync(
		join(lot.lotFolder, 'plan.md'),
		wiringPlanOf({ sections: wiringSectionOf({ rows: [wiringRowOf()] }) }),
	)
	return lot
}

const CALL_ROWS: CallRow[] = [
	callRow({
		label: 'a text edit -> written',
		changes: () => SUMMARY,
		exitCode: 0,
		output: () => rewritten('summary'),
		leaves: written,
	}),
	callRow({
		label: 'a path move -> written, the move printed',
		lot: oneEntryLot,
		changes: () => MOVED,
		exitCode: 0,
		output: () => [`placed ${ADDED_PATH}: entry 2`, rewritten('lots[1].paths')].join('\n'),
		leaves: written,
	}),
	callRow({
		label: 'an appended entry -> written, the entry announced',
		lot: oneEntryLot,
		changes: () => ({
			lots: [...ENTRY_ONE_COMMITTED, { paths: [ADDED_PATH], message: 'docs: the review' }],
		}),
		exitCode: 0,
		output: () =>
			`appended entry 4: docs: the review\nplaced ${ADDED_PATH}: entry 4\n${rewritten('lots[3]')}`,
		leaves: written,
	}),
	callRow({
		label: 'the same brief again -> already held',
		changes: () => ({}),
		exitCode: 0,
		output: () => `lot brief: ${LOT_NAME} already holds this brief: nothing written`,
	}),
	callRow({
		label: 'a placeholder signer and no new brief file -> the signer refused first',
		changes: () => SUMMARY,
		by: '<who>',
		from: (path) => `${path}.gone`,
		output: () =>
			'lot brief: refused: --by <who> is a placeholder, not a name: sign with your own name',
	}),
	callRow({
		label: 'a fixed field beside a move signed by a session -> the fixed field',
		lot: oneEntryLot,
		changes: () => ({ ...MOVED, branch: 'feat/y' }),
		...AS_SESSION,
		output: () =>
			`lot brief: branch changed: only the summary, the issue, the reviewer sections, step titles and behaviours, each lot's commit message and paths, and lots appended at the end change after the start, nothing written`,
	}),
	callRow({
		label: 'a move signed by a session beside a field fault -> the signer',
		lot: oneEntryLot,
		changes: () => ({ ...MOVED, ...badSection }),
		...AS_SESSION,
		output: () =>
			line(
				`${LOT_NAME}: a path move is signed by a person or the orchestrator, not lot-session (a lot session or a station)`,
			),
	}),
	callRow({
		label: 'a field fault beside a public-text fault -> the field fault',
		changes: (stored) => ({ ...linkBehaviour(stored), ...badSection }),
		output: () =>
			line(
				'sections[0].heading must be one non-empty line of at most 120 characters, without a leading #',
			),
	}),
	callRow({
		label: "a behaviour holding the lot's plan entry id -> its refusal",
		lot: damagedLot(markPlan),
		changes: behaviourOf('x asked as SUB1 says -> one'),
		output: () => line('steps[0].behaviours[0] holds a plan entry id'),
	}),
	callRow({
		label: 'a public-text fault beside a move outside the scope -> the public text',
		lot: oneEntryLot,
		changes: (stored) => ({
			...linkBehaviour(stored),
			lots: [stored.lots[0], { ...stored.lots[1], paths: ['other/a.ts'] }, stored.lots[2]],
		}),
		output: () => line('steps[0].behaviours[0] holds a path or a link'),
	}),
	callRow({
		label: 'a refused move beside a site left unbound -> the move',
		lot: wiredLot,
		changes: (stored) => ({
			lots: COMMITTED_MOVED,
			steps: [{ ...(stored.steps as object[])[0], behaviours: ['a call -> one answer'] }],
		}),
		output: () =>
			line(
				'changes/x.md is committed under entry 1: a committed path keeps its entry, it cannot go to entry 2',
			),
	}),
	callRow({
		label: 'a path outside the scope -> the line of today',
		lot: oneEntryLot,
		changes: (stored) => ({
			lots: [stored.lots[0], { ...stored.lots[1], paths: ['other/a.ts'] }, stored.lots[2]],
		}),
		output: () =>
			line(
				`other/a.ts lies outside the scope of ${LOT_NAME}: lot scope ${LOT_NAME} --add other/a.ts --by <person or orchestrator> --reason <why>, then lot brief again`,
			),
	}),
	callRow({
		label: 'unread scope lines -> the line of today',
		lot: damagedLot(unreadScopeOf),
		changes: () => MOVED,
		output: () =>
			line(
				`${LOT_NAME}: its scope-changes.jsonl holds 1 line(s) that do not read, so no move is judged; dialecte lot status ${LOT_NAME} says how`,
			),
	}),
	callRow({
		label: 'an append with a committed path in no entry -> the line of today',
		lot: () => movableLot(IN_FLIGHT_LOT),
		changes: (stored) => ({
			lots: [...stored.lots, { paths: [ADDED_PATH], message: 'docs: the review' }],
		}),
		output: () =>
			line(
				'changes/x.md is committed in no entry: place it into entry 2, the last existing one, before an entry is appended',
			),
	}),
	callRow({
		label: 'a path moved into an entry owning committed work -> the line of today',
		lot: oneEntryLot,
		changes: (stored) => ({
			lots: [
				{ ...stored.lots[0], paths: [...stored.lots[0].paths, 'src/v.ts'] },
				stored.lots[1],
				stored.lots[2],
			],
		}),
		output: () =>
			line(
				'entry 1 owns committed work: src/v.ts, not committed, cannot move into or out of it; place it into an open entry or append one',
			),
	}),
	callRow({
		label: 'a move on a lot naming no worktree -> its refusal',
		lot: damagedLot(dropWorktree),
		changes: () => MOVED,
		output: () => committedUnread('the lot names no worktree'),
	}),
	callRow({
		label: 'a move on a lot whose worktree is gone -> its refusal',
		lot: damagedLot((lot) => rmSync(lot.worktree, { recursive: true, force: true })),
		changes: () => MOVED,
		output: (lot) => committedUnread(`its worktree ${lot.worktree} is missing`),
	}),
	callRow({
		label: 'a move on a lot whose base does not read -> its refusal',
		lot: damagedLot(unbornHeadOf),
		changes: () => MOVED,
		output: (lot) =>
			committedUnread(
				`the repository at ${lot.worktree} has no commit yet: the lot is measured from its base, commit a base first`,
			),
	}),
	callRow({
		label: 'a brief stored by another writer after the judgement -> refused, that brief kept',
		changes: () => SUMMARY,
		meanwhile: (lot, text) => recordBrief({ lotFolder: lot.lotFolder, text }),
		output: () =>
			line(
				`${LOT_NAME}: its stored brief changed since this call read it; take that change into the new brief, then run this again`,
			),
		leaves: ({ before, meanwhile }) => ({ stored: meanwhile, links: [[before, meanwhile]] }),
	}),
]

function linkOf([from, to]: [string, string]): { from: string; to: string } {
	const [old, next] = [from, to].map((text) => createHash('sha256').update(text).digest('hex'))
	return { from: old, to: next }
}

describe('dialecte lot brief, one call', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(CALL_ROWS)('$label', (row) => {
		const lot = row.lot()
		const briefPath = join(lot.lotFolder, 'brief.json')
		const before = readFileSync(briefPath, 'utf8')
		const stored = JSON.parse(before) as Brief
		const next = `${JSON.stringify({ ...stored, ...row.changes(stored) }, null, 2)}\n`
		const meanwhile = `${JSON.stringify({ ...stored, goal: 'Another goal.' }, null, 2)}\n`
		const from = join(temporaryFolder('dialecte-new-brief-'), 'brief.json')
		writeFileSync(from, next)
		const known = readTransitions({ lotFolder: lot.lotFolder }).length
		between.run = () => row.meanwhile(lot, meanwhile)

		const result = runLot({
			cwd: row.cwd(lot),
			argv: ['brief', LOT_NAME, '--from', row.from(from), '--by', row.by, '--reason', 'the case'],
		})

		expect({
			result,
			stored: readFileSync(briefPath, 'utf8'),
			links: readTransitions({ lotFolder: lot.lotFolder })
				.slice(known)
				.map((transition) => transition.brief),
			pending: existsSync(`${briefPath}.next`),
		}).toEqual({
			result: { exitCode: row.exitCode, output: row.output(lot) },
			stored: row.leaves({ before, next, meanwhile }).stored,
			links: row.leaves({ before, next, meanwhile }).links.map(linkOf),
			pending: false,
		})
	})
})
