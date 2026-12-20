import type { RunnerEvent, RunnerSession } from './runner.types.ts'

export type EventHub = {
	emit(event: RunnerEvent): void
	subscribe: RunnerSession['subscribe']
}
