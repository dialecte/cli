import { ULID_DIGITS, ULID_RANDOM_DIGITS, ULID_TIME_DIGITS } from './records.constants.ts'

import type { RecordStamp, RecordStampParams, UlidParams } from './records.types.ts'

/** The ULID of a time in milliseconds and ten random bytes. */
export function ulidOf(params: UlidParams): string {
	const { time, random } = params
	const chance = random.reduce(function joined(total, byte) {
		return (total << 8n) | BigInt(byte)
	}, 0n)
	return [
		digitsOf({ value: BigInt(time), length: ULID_TIME_DIGITS }),
		digitsOf({ value: chance, length: ULID_RANDOM_DIGITS }),
	].join('')
}

/** The id and time of a record, made once, kept over every try of an append. */
export function recordStampOf(params: RecordStampParams): RecordStamp {
	const { at, random } = params
	return { id: ulidOf({ time: at.getTime(), random }), writtenAt: at.toISOString() }
}

function digitsOf(params: { value: bigint; length: number }): string {
	const { value, length } = params
	return Array.from({ length }, function digitAt(_, index) {
		const shift = BigInt(5 * (length - 1 - index))
		return ULID_DIGITS[Number((value >> shift) & 31n)]
	}).join('')
}
