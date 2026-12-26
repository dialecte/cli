/** A new record is refused when its id exists or what it supersedes does not fit (S2). */
import { standingFaultsOf } from './standing-faults.ts'

import { describe, expect, it } from 'vitest'

import type { FactoryRecord, RecordFault } from './records.types.ts'

const FIRST = '01MAS3HPG00000000000000001'
const SECOND = '01MAS3HPG00000000000000002'
const ABSENT = '01MAS3HPG00000000000000009'

const STORED: FactoryRecord = {
	envelope: 1,
	id: FIRST,
	kind: 'note',
	kindVersion: 1,
	subject: { kind: 'lot', id: '0001-a-lot' },
	author: { actor: 'role:builder', via: null },
	writtenAt: '2026-12-26T12:00:00.000Z',
	parents: [],
	supersedes: [],
	visibility: 'shared',
	body: { title: 'A note' },
}

const NEW: FactoryRecord = { ...STORED, id: SECOND }

describe('standingFaultsOf', () => {
	it.each<{ name: string; record: FactoryRecord; faults: RecordFault[] }>([
		{
			name: 'an id the stream holds',
			record: STORED,
			faults: [{ field: 'id', why: 'already in the stream' }],
		},
		{
			name: 'superseding an unknown id',
			record: { ...NEW, supersedes: [ABSENT] },
			faults: [{ field: 'supersedes[0]', why: 'no record of the stream' }],
		},
		{
			name: 'superseding a record of another kind',
			record: { ...NEW, kind: 'memo', supersedes: [FIRST] },
			faults: [{ field: 'supersedes[0]', why: 'a record of another kind' }],
		},
		{
			name: 'superseding a record of another subject',
			record: { ...NEW, subject: { kind: 'lot', id: '0002-other' }, supersedes: [FIRST] },
			faults: [{ field: 'supersedes[0]', why: 'a record of another subject' }],
		},
		{
			name: 'superseding a record of another subject kind',
			record: { ...NEW, subject: { kind: 'plan', id: '0001-a-lot' }, supersedes: [FIRST] },
			faults: [{ field: 'supersedes[0]', why: 'a record of another subject' }],
		},
		{ name: 'an unknown parent', record: { ...NEW, parents: [ABSENT] }, faults: [] },
		{ name: 'superseding a record that fits', record: { ...NEW, supersedes: [FIRST] }, faults: [] },
	])('S2: $name', ({ record, faults }) => {
		expect(standingFaultsOf({ record, stream: [STORED] })).toEqual(faults)
	})
})
