/**
 * An accept, a revision and a retirement line each name the build that wrote them, and their readers read them as
 * before; so does a commit hook's gate record.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { stationRun, timeOf } from '../../../test/report-events.ts'
import { createScratchRepository, temporaryFolder } from '../../../test/scratch-repository.ts'
import { treeOfWorkingFiles } from '../../../test/scratch-tree.ts'
import { runningJudge } from '../judge/running-judge.ts'
import { readStoreLines } from '../store/store-lines.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { appendAcceptLine, readAcceptLines } from '../tdd/accept-evidence.ts'
import { appendRevisionLine, readRevisions } from '../tdd/lot-declaration.ts'
import { RETIRED_STORE_KIND } from '../tdd/retired-reds.constants.ts'
import { appendRetiredLine, readRetiredReds } from '../tdd/retired-reds.ts'
import {
	draftHookRecord,
	gateRecordPathsOf,
	readGateRecordFile,
	writeGateRecord,
} from './gate-records.ts'
import { resolveGateStore, withGateSequence } from './gate-sequence.ts'

import { describe, expect, it, vi } from 'vitest'

import type { Judge } from '../judge/judge.types.ts'
import type { AcceptStoreLine } from '../tdd/accept-evidence.types.ts'
import type { RetiredRedLine } from '../tdd/retired-reds.types.ts'
import type { RevisionStoreLine } from '../tdd/tdd.types.ts'

vi.mock('../judge/running-judge.ts', function mockedRunningJudge() {
	return { runningJudge: vi.fn() }
})

const JUDGE: Judge = { version: 1, commit: 'a'.repeat(40), dirty: false, from: 'source' }
const AT = '2026-01-01T00:00:00.000Z'
const REVISION_CASE = 'src/a.test.ts::a'

const ACCEPT: AcceptStoreLine = {
	kind: 'accept',
	package: '.',
	case: 'src/a.test.ts::a',
	caseHash: 'c'.repeat(64),
	fileHash: 'f'.repeat(64),
	evidence: 'person',
	reason: 'a reason',
	at: AT,
	by: 'a person',
}

const REVISION: RevisionStoreLine = {
	entry: REVISION_CASE,
	reason: 'a reason',
	at: timeOf('09:10'),
	station: { start: timeOf('09:00') },
}

const RETIREMENT: RetiredRedLine = {
	kind: RETIRED_STORE_KIND,
	package: '.',
	case: 'src/a.test.ts::a',
	redAt: AT,
	through: AT,
	reason: 'a reason',
	by: 'a person',
	at: AT,
}

/** The line as the store file holds it. */
function storedLines(params: { lotFolder: string; file: string }): unknown[] {
	return readStoreLines({ file: join(params.lotFolder, params.file) })
}

function writeAccept(lotFolder: string): void {
	appendAcceptLine({ lotFolder, line: ACCEPT })
}

function readAccept(lotFolder: string): unknown[] {
	return readAcceptLines({ lotFolder, package: '.' })
}

function writeRevision(lotFolder: string): void {
	appendRevisionLine({ lotFolder, line: REVISION })
}

/**
 * The revisions of a package declaring the case revised, as its lot store backs them: the line's own test-writer run
 * is in the events.
 */
function readRevision(lotFolder: string): unknown {
	const root = temporaryFolder('dialecte-judge-root-')
	mkdirSync(join(root, '.dialecte'))
	writeFileSync(
		join(root, '.dialecte', 'lot.json'),
		JSON.stringify({ revised: [{ case: REVISION_CASE, reason: 'a reason' }] }),
	)
	const events = stationRun({
		run: 'run-test-writer-1',
		station: 'test-writer',
		start: '09:00',
		end: '09:30',
		startFields: { step: 1 },
		endFields: { step: 1 },
	})
	writeFileSync(
		join(lotFolder, STORE_FILES.events),
		events.map((event) => `${JSON.stringify(event)}\n`).join(''),
	)
	return readRevisions({ root, lotFolder })
}

function writeRetirement(lotFolder: string): void {
	appendRetiredLine({ lotFolder, line: RETIREMENT })
}

function readRetirement(lotFolder: string): unknown[] {
	return readRetiredReds({ lotFolder, package: '.' })
}

describe('store lines', () => {
	const ROWS = [
		{
			name: 'J2 an accept line -> names the judge and reads back',
			file: STORE_FILES.accepts,
			write: writeAccept,
			read: readAccept,
			stored: { ...ACCEPT, judge: JUDGE },
			readBack: [{ ...ACCEPT, judge: JUDGE }],
		},
		{
			name: 'J2 a revision line -> names the judge and reads back',
			file: STORE_FILES.revisions,
			write: writeRevision,
			read: readRevision,
			stored: { ...REVISION, judge: JUDGE },
			readBack: [{ case: REVISION_CASE, reason: 'a reason' }],
		},
		{
			name: 'J2 a retirement line -> names the judge and reads back',
			file: STORE_FILES.retirements,
			write: writeRetirement,
			read: readRetirement,
			stored: { ...RETIREMENT, judge: JUDGE },
			readBack: [
				{
					case: RETIREMENT.case,
					redAt: AT,
					through: AT,
					reason: RETIREMENT.reason,
					by: RETIREMENT.by,
					at: AT,
				},
			],
		},
	]

	it.each(ROWS)('$name', ({ file, write, read, stored, readBack }) => {
		vi.mocked(runningJudge).mockReturnValue(JUDGE)
		const lotFolder = temporaryFolder('dialecte-judge-lot-')

		write(lotFolder)

		expect({ stored: storedLines({ lotFolder, file }), readBack: read(lotFolder) }).toEqual({
			stored: [stored],
			readBack,
		})
	})
})

describe('a commit hook record', () => {
	it("J3 a commit hook's drafted record written -> names the judge", () => {
		vi.mocked(runningJudge).mockReturnValue(JUDGE)
		const root = createScratchRepository({ 'src/a.ts': 'export {}\n' })
		const store = resolveGateStore({ root, lotWorktree: false })
		const paths = gateRecordPathsOf(root)
		const drafted = draftHookRecord({ root, tree: treeOfWorkingFiles(root), steps: [] })

		if (!('refused' in store))
			withGateSequence({ store, run: (held) => writeGateRecord({ held, paths, ...drafted }) })

		expect(readGateRecordFile(paths.hook)).toMatchObject({ mode: 'hook', judge: JUDGE })
	})
})
