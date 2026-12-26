/**
 * What the relay refuses once a stop was acknowledged (design notes: step 4
 * implementation points). The frames and lines are written out here, never read from the constants under test.
 */
import { promptTextsOf } from '../factory/runner/__tests__/chat-kit.ts'
import { ackOf, frameWhere, runReaderOf } from './__tests__/relay-case.ts'
import { PATIENT_BOUNDS, withoutFollowUpClock } from './__tests__/runner-verb-run.ts'
import { withStationCase } from './__tests__/station-case.ts'
import { turnGateOf } from './__tests__/turn-gate.ts'

import { describe, expect, it } from 'vitest'

describe('relay frames: a stop seals prompts at once -> a later prompt refused, the session never gets it', () => {
	it.skipIf(process.platform === 'win32')(
		'a prompt frame after the stopping ack, the turn still in flight -> ack refused "the run is ending: no prompt is accepted", one prompt at the agent',
		async () => {
			const gate = turnGateOf()
			await withStationCase({
				station: 'test-writer',
				step: 1,
				bounds: PATIENT_BOUNDS,
				script: { turns: [{ steps: [gate.step], end: { kind: 'cancelled' } }] },
				deps: () => ({ clock: withoutFollowUpClock() }),
				check: gate.releasedAfter(async (run) => {
					const reader = await runReaderOf({ home: run.home.path })
					try {
						const started = await frameWhere({
							reader,
							isWanted: (frame) => frame.type === 'event' && frame.event.kind === 'prompt-started',
						})
						expect(started).toMatchObject({ type: 'event' })

						reader.send({ type: 'stop', id: 's1' })
						const stopping = await ackOf({ reader, id: 's1' })
						expect(stopping).toEqual({ type: 'ack', id: 's1', result: 'stopping' })
						reader.send({ type: 'prompt', id: 'p1', text: 'one more thing' })
						const refused = await ackOf({ reader, id: 'p1' })
						expect(refused).toEqual({
							type: 'ack',
							id: 'p1',
							result: 'refused',
							line: 'the run is ending: no prompt is accepted',
						})
						gate.release()
						await run.running

						expect(promptTextsOf(run.fake)).toHaveLength(1)
					} finally {
						gate.release()
						reader.close()
						await run.running.catch(() => undefined)
					}
				}),
			})
		},
	)
})
