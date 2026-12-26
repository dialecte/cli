/** Records are ordered by position, then parent first, then id (O1). */
import { inRecordOrder } from './record-order.ts'

import { describe, expect, it } from 'vitest'

import type { Orderable } from './records.types.ts'

function at(position: number, id: string, ...parents: string[]): Orderable {
	return { position, id, parents }
}

describe('inRecordOrder', () => {
	it.each<{ name: string; records: Orderable[]; ids: string[] }>([
		{
			name: 'records in reverse → by position, not by id',
			records: [at(2, 'a'), at(1, 'b'), at(0, 'c')],
			ids: ['c', 'b', 'a'],
		},
		{
			name: 'two at one position, the parent sorting after its child → parent first',
			records: [at(0, 'a', 'b'), at(0, 'b')],
			ids: ['b', 'a'],
		},
		{
			name: 'a chain of three at one position, ids the other way → along the chain',
			records: [at(0, 'a', 'b'), at(0, 'b', 'c'), at(0, 'c')],
			ids: ['c', 'b', 'a'],
		},
		{
			name: 'two unrelated at one position → by id',
			records: [at(0, 'b'), at(0, 'a')],
			ids: ['a', 'b'],
		},
		{
			name: 'a child at an earlier position than its parent → position first',
			records: [at(1, 'a'), at(0, 'b', 'a')],
			ids: ['b', 'a'],
		},
		{
			name: 'an unknown parent → by id',
			records: [at(0, 'b', 'z'), at(0, 'a')],
			ids: ['a', 'b'],
		},
		{
			name: 'two naming each other → both kept, by id',
			records: [at(0, 'b', 'a'), at(0, 'a', 'b')],
			ids: ['a', 'b'],
		},
	])('O1: $name', ({ records, ids }) => {
		expect(
			inRecordOrder({ records }).map(function idOf(record) {
				return record.id
			}),
		).toEqual(ids)
	})

	it('O1: ids of both cases → by code unit, whatever the machine’s language', () => {
		expect(
			inRecordOrder({ records: [at(0, 'a'), at(0, 'B')] }).map(function idOf(record) {
				return record.id
			}),
		).toEqual(['B', 'a'])
	})
})
