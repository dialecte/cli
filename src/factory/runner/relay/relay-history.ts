import type { RunnerEvent } from '../runner.types.ts'
import type { RelayEventFrame, RelayHistory } from './relay.types.ts'

/** The in-memory ring of the relay: the last `limit` events with their numbers, and how many it dropped. */
export function relayHistoryOf(params: { limit: number }): RelayHistory {
	const kept: RelayEventFrame[] = []
	let last = 0
	return {
		add(event: RunnerEvent): RelayEventFrame {
			last += 1
			const frame: RelayEventFrame = { type: 'event', seq: last, event }
			kept.push(frame)
			if (kept.length > params.limit) kept.shift()
			return frame
		},
		frames: () => kept,
		cut: () => last - kept.length,
	}
}
