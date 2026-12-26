import type { Orderable, RecordOrderParams } from './records.types.ts'

/** The records by position, a parent before its child at one position, then by id. */
export function inRecordOrder<Item extends Orderable>(params: RecordOrderParams<Item>): Item[] {
	const sorted = [...params.records].sort(function byPositionThenId(left, right) {
		return left.position - right.position || byCodeUnit({ left: left.id, right: right.id })
	})
	const positions = [
		...new Set(
			sorted.map(function positionOf(record) {
				return record.position
			}),
		),
	]
	return positions.flatMap(function positionInOrder(position) {
		return parentsFirst(
			sorted.filter(function isThere(record) {
				return record.position === position
			}),
		)
	})
}

/** The same order on every machine, whatever its language. */
function byCodeUnit(params: { left: string; right: string }): number {
	const { left, right } = params
	if (left === right) return 0
	return left < right ? -1 : 1
}

/**
 * The first by id whose parents are all placed, again and again. When a loop of parents leaves none free, the first
 * by id goes, even one that only hangs from the loop and so comes before its parent.
 */
function parentsFirst<Item extends Orderable>(records: readonly Item[]): Item[] {
	if (records.length === 0) return []
	const waiting = new Set(
		records.map(function idOf(record) {
			return record.id
		}),
	)
	const free = records.find(function hasNoWaitingParent(record) {
		return !record.parents.some(function isWaiting(parent) {
			return waiting.has(parent)
		})
	})
	const next = free ?? records[0]
	const rest = records.filter(function isNotNext(record) {
		return record !== next
	})
	return [next, ...parentsFirst(rest)]
}
