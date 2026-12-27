// Generated from handoff-1.schema.json by npm run schema:generate. Do not edit.

import type { RecordEnvelopePath, RecordEnvelopeText } from './record-envelope.schema.generated.ts'

/** The hand-off a station's end leaves about its lot */
export type Handoff1 = {
	kind: 'handoff'
	kindVersion: 1
	visibility: 'shared'
	subject: {
		kind?: 'lot'
		[key: string]: unknown
	}
	body: {
		fromStation: string
		run: string
		summary: RecordEnvelopeText
		left: readonly { text: RecordEnvelopeText; at?: RecordEnvelopePath }[]
	}
	[key: string]: unknown
}
