/** `transcriptOf`: what a run keeps of each prompt's last message (design SO5-A section 2: its last 4 000 characters). */
import { transcriptOf } from './transcript.ts'

import { describe, expect, it } from 'vitest'

import type { RunnerEvent, RunnerSession } from '../runner.types.ts'

/** The texts the transcript keeps of one runner prompt whose message arrives as `chunks`. */
function keptTextsOf(chunks: readonly string[]): readonly string[] {
	let emit: (event: RunnerEvent) => void = () => undefined
	const session = {
		subscribe: (params: { listener: (event: RunnerEvent) => void }) => {
			emit = params.listener
			return () => undefined
		},
	} as unknown as RunnerSession
	const transcript = transcriptOf({ session })
	emit({ kind: 'prompt-started', promptId: 'prompt-1', from: 'runner' })
	for (const text of chunks) {
		emit({
			kind: 'update',
			update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } },
		})
	}
	emit({
		kind: 'prompt-ended',
		promptId: 'prompt-1',
		outcome: { kind: 'ended', stopReason: 'end_turn' },
	})
	return transcript.prompts().map((prompt) => prompt.text)
}

describe('transcriptOf: a long last message -> its last 4 000 characters kept', () => {
	it.each<{ name: string; chunks: string[]; kept: string }>([
		{
			name: 'one chunk of 4 500 characters -> the last 4 000',
			chunks: [`${'a'.repeat(500)}${'b'.repeat(3_983)}\nverdict: approve`],
			kept: `${'b'.repeat(3_983)}\nverdict: approve`,
		},
		{
			name: 'two chunks of 3 000 characters -> the last 4 000 of both',
			chunks: ['a'.repeat(3_000), 'b'.repeat(3_000)],
			kept: `${'a'.repeat(1_000)}${'b'.repeat(3_000)}`,
		},
	])('$name', ({ chunks, kept }) => {
		expect(keptTextsOf(chunks)).toEqual([kept])
	})
})
