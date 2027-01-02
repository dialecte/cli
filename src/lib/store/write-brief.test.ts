/** `writeBrief`: one brief write inside one hold of the lot's record lock, alone or after another one. */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { createBriefWorkspace, writeStoreLot } from '../../../test/brief-workspace.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { recordBrief, transitionOf, writeRecordFile } from '../../../test/store-records.ts'
import { HOLD_SCRIPT, PID_LOCK_MODULE } from '../../../test/two-writers.constants.ts'
import { startHeldChild } from '../../../test/two-writers.ts'
import { lockWriterOfText } from '../pid-lock.ts'
import { readCheckedLotState, registryOfLotFolder } from './lot-records.ts'
import { readTransitions } from './transitions.ts'
import {
	HOLD_UNTIL_RELEASED_MS,
	LOCK_WAIT_CASE_TIMEOUT,
	RELEASE_FILE,
	RELEASE_ON_FILE_SCRIPT,
} from './update-record-lock-wait.constants.ts'
import { writeBrief } from './write-brief.ts'

import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'

import type { BriefUpdate } from './write-brief.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const BY = 'person-a'
const REASON = 'the case rewrites the brief'
const NOW = new Date('2026-11-17T12:00:00.000Z')

type Lot = { folder: string; first: string; second: string; third: string }

/** What a row puts in place before the write: what the caller judged and answers. */
type Arranged = { judged?: string; answer: BriefUpdate; line?: string }

/** A lot holding the brief `first`, with two later texts of it. */
function createLot(): Lot {
	const folder = writeStoreLot({
		workspace: createBriefWorkspace(),
		name: '0001-repo-branch',
		scope: ['src/'],
	})
	const first = readFileSync(join(folder, 'brief.json'), 'utf8')
	function textWith(summary: string): string {
		return `${JSON.stringify({ ...(JSON.parse(first) as object), summary }, null, 2)}\n`
	}
	return {
		folder,
		first,
		second: textWith('A second text.'),
		third: textWith('A third text.'),
	}
}

function lockPathOf(lot: Lot): string {
	return join(lot.folder, 'record.lock')
}

function pendingPathOf(lot: Lot): string {
	return join(lot.folder, 'brief.json.next')
}

/** The stored brief, the transitions, the pending file, the record lock and the lot's damage, as they stand. */
function stateOf(lot: Lot) {
	const checked = readCheckedLotState({
		lotFolder: lot.folder,
		registry: registryOfLotFolder(lot.folder),
	})
	const transitions = readTransitions({ lotFolder: lot.folder })
	return {
		stored: readFileSync(join(lot.folder, 'brief.json'), 'utf8'),
		chain: transitions.flatMap((transition) =>
			transition.brief === undefined ? [] : [transition.brief],
		),
		// the transitions of the writer under test, whole
		appended: transitions.filter((transition) => transition.cause.by === BY),
		pending: existsSync(pendingPathOf(lot)),
		locked: existsSync(lockPathOf(lot)),
		damage: checked !== undefined && 'damage' in checked ? checked.damage : undefined,
	}
}

/** The hashes of a `brief` transition from one text to another, as `recordBrief` writes them. */
function linkOf(from: string, to: string): { from: string; to: string } {
	function hashOf(text: string): string {
		return createHash('sha256').update(text).digest('hex')
	}
	return { from: hashOf(from), to: hashOf(to) }
}

/** The whole transition the writer appends: the last state and position kept, who, why and both hashes. */
function appendedOf(params: { seq: number; state?: 'ready'; from: string; to: string }): object {
	return {
		seq: params.seq,
		at: NOW.toISOString(),
		lot: '0001-repo-branch',
		state: params.state ?? 'working',
		position: { step: 1, of: 3, station: null, round: null },
		cause: { kind: 'brief', by: BY, reason: REASON },
		question: null,
		simulated: false,
		brief: linkOf(params.from, params.to),
	}
}

/** The lot's record lock taken by another process until the test ends; the refusal line that names it. */
async function holdRecordLock(lot: Lot): Promise<string> {
	const childFolder = temporaryFolder('brief-lock-')
	const lockPath = lockPathOf(lot)
	const held = startHeldChild({
		folder: childFolder,
		hold: HOLD_SCRIPT,
		release: RELEASE_ON_FILE_SCRIPT,
		holdMs: HOLD_UNTIL_RELEASED_MS,
		args: [PID_LOCK_MODULE, lockPath],
	})
	onTestFinished(async function releaseHeldLock() {
		writeFileSync(join(childFolder, RELEASE_FILE), '')
		await held.exited
	})
	await held.ready
	const holder = lockWriterOfText({ text: readFileSync(lockPath, 'utf8') })
	return `the record at ${join(lot.folder, 'brief.json')} is locked by process ${holder.pid} (started ${holder.started}): wait for it or stop it, then run this again`
}

type Row = {
	label: string
	arrange: (lot: Lot) => Arranged | Promise<Arranged>
	expected: (lot: Lot, arranged: Arranged) => object
}

const ROWS: Row[] = [
	{
		label: 'a stored brief changed since the caller judged it -> refused, nothing written',
		arrange: (lot) => {
			recordBrief({ lotFolder: lot.folder, text: lot.second })
			return { judged: lot.first, answer: { text: lot.third } }
		},
		expected: (lot) => ({
			outcome: {
				refused: `${basename(lot.folder)}: its stored brief changed since this call read it; take that change into the new brief, then run this again`,
				by: 'changed',
			},
			seen: [],
			stored: lot.second,
			chain: [linkOf(lot.first, lot.second)],
			appended: [],
			pending: false,
			locked: false,
			damage: undefined,
		}),
	},
	{
		label:
			'the record lock held by another process past the wait -> refused naming the holder, no pending file and no transition',
		arrange: async (lot) => {
			const line = await holdRecordLock(lot)
			return { judged: lot.first, answer: { text: lot.second }, line }
		},
		expected: (lot, arranged) => ({
			outcome: { refused: arranged.line, by: 'lock' },
			seen: [],
			stored: lot.first,
			chain: [],
			appended: [],
			pending: false,
			locked: true,
			damage: undefined,
		}),
	},
	{
		label: 'a write after a whole one -> stored, one chain of hashes, no pending file',
		arrange: (lot) => {
			writeRecordFile({
				folder: lot.folder,
				name: 'transitions/000002.json',
				text: `${JSON.stringify(transitionOf({ seq: 2, state: 'ready' }))}\n`,
			})
			recordBrief({ lotFolder: lot.folder, text: lot.second })
			return { judged: lot.second, answer: { text: lot.third } }
		},
		expected: (lot) => ({
			outcome: { written: lot.third },
			seen: [{ text: lot.second, locked: true }],
			stored: lot.third,
			chain: [linkOf(lot.first, lot.second), linkOf(lot.second, lot.third)],
			appended: [appendedOf({ seq: 4, state: 'ready', from: lot.second, to: lot.third })],
			pending: false,
			locked: false,
			damage: undefined,
		}),
	},
	{
		label:
			'a write after one stopped after its transition -> the first brief put in place, then the second stored',
		arrange: (lot) => {
			recordBrief({ lotFolder: lot.folder, text: lot.second })
			writeFileSync(join(lot.folder, 'brief.json'), lot.first)
			writeFileSync(pendingPathOf(lot), lot.second)
			return { answer: { text: lot.third } }
		},
		expected: (lot) => ({
			outcome: { written: lot.third },
			seen: [{ text: lot.second, locked: true }],
			stored: lot.third,
			chain: [linkOf(lot.first, lot.second), linkOf(lot.second, lot.third)],
			appended: [appendedOf({ seq: 3, from: lot.second, to: lot.third })],
			pending: false,
			locked: false,
			damage: undefined,
		}),
	},
	{
		label:
			'a caller that judged the text before one stopped after its transition -> the first brief put in place, refused as changed',
		arrange: (lot) => {
			recordBrief({ lotFolder: lot.folder, text: lot.second })
			writeFileSync(join(lot.folder, 'brief.json'), lot.first)
			writeFileSync(pendingPathOf(lot), lot.second)
			return { judged: lot.first, answer: { text: lot.third } }
		},
		expected: (lot) => ({
			outcome: {
				refused: `${basename(lot.folder)}: its stored brief changed since this call read it; take that change into the new brief, then run this again`,
				by: 'changed',
			},
			seen: [],
			stored: lot.second,
			chain: [linkOf(lot.first, lot.second)],
			appended: [],
			pending: false,
			locked: false,
			damage: undefined,
		}),
	},
	{
		label:
			'a write after one stopped before its transition -> its pending file overwritten, the chain from the stored brief',
		arrange: (lot) => {
			writeFileSync(pendingPathOf(lot), lot.second)
			return { judged: lot.first, answer: { text: lot.third } }
		},
		expected: (lot) => ({
			outcome: { written: lot.third },
			seen: [{ text: lot.first, locked: true }],
			stored: lot.third,
			chain: [linkOf(lot.first, lot.third)],
			appended: [appendedOf({ seq: 2, from: lot.first, to: lot.third })],
			pending: false,
			locked: false,
			damage: undefined,
		}),
	},
	{
		label:
			'a transition that cannot be written -> a refusal with its reason, the brief as before, no pending file',
		arrange: (lot) => {
			writeRecordFile({
				folder: lot.folder,
				name: 'transitions/999999.json',
				text: `${JSON.stringify(transitionOf({ seq: 999_999 }))}\n`,
			})
			return { judged: lot.first, answer: { text: lot.second } }
		},
		expected: (lot) => ({
			outcome: {
				refused: `the lot ${lot.folder} holds transition 999,999: a transition 1,000,000 is refused`,
				by: 'transition',
			},
			seen: [{ text: lot.first, locked: true }],
			stored: lot.first,
			chain: [],
			appended: [],
			pending: false,
			locked: false,
			damage: undefined,
		}),
	},
	{
		label: 'the caller refuses the text read in the hold -> its line, nothing written',
		arrange: () => ({ answer: { refuse: 'the entries changed meanwhile' } }),
		expected: (lot) => ({
			outcome: { refused: 'the entries changed meanwhile', by: 'update' },
			seen: [{ text: lot.first, locked: true }],
			stored: lot.first,
			chain: [],
			appended: [],
			pending: false,
			locked: false,
			damage: undefined,
		}),
	},
]

describe('writeBrief', () => {
	it.each(ROWS)('$label', { timeout: LOCK_WAIT_CASE_TIMEOUT }, async ({ arrange, expected }) => {
		const lot = createLot()
		const arranged = await arrange(lot)
		const seen: { text: string; locked: boolean }[] = []

		expect({
			outcome: writeBrief({
				lotFolder: lot.folder,
				by: BY,
				reason: REASON,
				now: NOW,
				judged: arranged.judged,
				next: ({ text }) => {
					seen.push({ text, locked: existsSync(lockPathOf(lot)) })
					return arranged.answer
				},
			}),
			seen,
			...stateOf(lot),
		}).toEqual(expected(lot, arranged))
	})
})
