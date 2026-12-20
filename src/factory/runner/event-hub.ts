import type { EventHub } from './event-hub.types.ts'
import type { RunnerEvent } from './runner.types.ts'

/** The readers of a session: every event to each in order; a reader that throws is dropped and the others told. */
export function eventHubOf(): EventHub {
	const listeners = new Set<(event: RunnerEvent) => void>()

	function emit(event: RunnerEvent): void {
		const dropped: string[] = []
		for (const listener of listeners) {
			try {
				listener(event)
			} catch (error) {
				listeners.delete(listener)
				dropped.push(error instanceof Error ? error.message : String(error))
			}
		}
		for (const reason of dropped) emit({ kind: 'reader-dropped', reason })
	}

	return {
		emit,
		subscribe({ listener }) {
			listeners.add(listener)
			return function unsubscribe() {
				listeners.delete(listener)
			}
		},
	}
}
