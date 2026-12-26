import type { ReceiptFlag } from './tdd.types.ts'

/** What one verdict of a run on the base makes of a case's judgement and receipt. */
export type BaseVerdictFields = {
	kind: 'refused' | 'red'
	reason?: string
	message?: string
	flags?: ReceiptFlag[]
	productionHash?: string
	onLotBase?: true
	overlaid?: string[]
	overlaidAdditive?: string[]
}

/** The ran-green map always refuses, with a reason. */
export type RanGreenVerdictFields = BaseVerdictFields & { kind: 'refused'; reason: string }
