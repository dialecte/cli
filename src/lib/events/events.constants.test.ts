import { STORE_FILES } from '../store/store.constants.ts'
import { EVENT_FIELDS_BY_KIND } from './events.constants.ts'

import { describe, expect, it } from 'vitest'

describe('STORE_FILES', () => {
	it('events → the file beside transitions/ is events.jsonl', () => {
		expect(STORE_FILES.events).toBe('events.jsonl')
	})
})

describe('EVENT_FIELDS_BY_KIND: what a reused green reads', () => {
	it.each([
		{ kind: 'step.end', field: 'judged' },
		{ kind: 'station.end', field: 'judgedKey' },
		{ kind: 'station.start', field: 'lotBase' },
		{ kind: 'station.end', field: 'lotBase' },
	])('$kind → the reader keeps its $field', ({ kind, field }) => {
		expect(EVENT_FIELDS_BY_KIND[kind]).toContain(field)
	})
})
