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

function chunkEventOf(text: string): RunnerEvent {
	return {
		kind: 'update',
		update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } },
	}
}

const TOOL_USE: RunnerEvent = { kind: 'update', update: { sessionUpdate: 'tool_call' } }

/** What the transcript keeps of runner prompts given as their events, and whether each says it lost text. */
function keptPromptsOf(params: { prompts: readonly (readonly RunnerEvent[])[]; limit?: number }) {
	const { prompts, limit } = params
	let emit: (event: RunnerEvent) => void = () => undefined
	const session = {
		subscribe: (subscriber: { listener: (event: RunnerEvent) => void }) => {
			emit = subscriber.listener
			return () => undefined
		},
	} as unknown as RunnerSession
	const asked = { session, ...(limit !== undefined && { limit }) }
	const transcript = transcriptOf(asked)
	for (const events of prompts) {
		emit({ kind: 'prompt-started', promptId: 'prompt-1', from: 'runner' })
		for (const event of events) emit(event)
		emit({
			kind: 'prompt-ended',
			promptId: 'prompt-1',
			outcome: { kind: 'ended', stopReason: 'end_turn' },
		})
	}
	return transcript
		.prompts()
		.map((prompt) => ({ text: prompt.text, cut: Reflect.get(prompt, 'cut') as unknown }))
}

const LONG_LIMIT = 100_000

describe('transcriptOf: a limit from the caller or none -> that much of the last message, and whether text was cut', () => {
	it.each<{
		name: string
		limit?: number
		prompts: RunnerEvent[][]
		kept: { text: string; cut?: true }[]
	}>([
		{
			name: '4 001 characters under a limit of 100 000 -> whole',
			limit: LONG_LIMIT,
			prompts: [[chunkEventOf(`s${'a'.repeat(4_000)}`)]],
			kept: [{ text: `s${'a'.repeat(4_000)}` }],
		},
		{
			name: 'as many characters as the limit -> whole',
			limit: LONG_LIMIT,
			prompts: [[chunkEventOf(`s${'a'.repeat(99_999)}`)]],
			kept: [{ text: `s${'a'.repeat(99_999)}` }],
		},
		{
			name: 'one character over the limit -> its last ones, cut',
			limit: LONG_LIMIT,
			prompts: [[chunkEventOf(`s${'a'.repeat(100_000)}`)]],
			kept: [{ text: 'a'.repeat(100_000), cut: true }],
		},
		{
			name: 'two chunks over the limit together, then a small one -> still cut',
			limit: 10,
			prompts: [[chunkEventOf('aaaaaa'), chunkEventOf('bbbbbb'), chunkEventOf('c')]],
			kept: [{ text: 'aaabbbbbbc', cut: true }],
		},
		{
			name: 'no limit, 4 500 characters -> the last 4 000, cut',
			prompts: [[chunkEventOf(`${'a'.repeat(500)}${'b'.repeat(4_000)}`)]],
			kept: [{ text: 'b'.repeat(4_000), cut: true }],
		},
		{
			name: 'no limit, 4 000 characters -> whole',
			prompts: [[chunkEventOf('b'.repeat(4_000))]],
			kept: [{ text: 'b'.repeat(4_000) }],
		},
		{
			name: 'a long message before a tool use, a short last one -> nothing cut',
			limit: 10,
			prompts: [[chunkEventOf('a'.repeat(20)), TOOL_USE, chunkEventOf('short')]],
			kept: [{ text: 'short' }],
		},
		{
			name: 'a cut prompt, then a short one -> only the first says so',
			limit: 10,
			prompts: [[chunkEventOf('a'.repeat(11))], [chunkEventOf('short')]],
			kept: [{ text: 'a'.repeat(10), cut: true }, { text: 'short' }],
		},
	])('$name', ({ limit, prompts, kept }) => {
		expect(keptPromptsOf({ prompts, limit })).toEqual(kept)
	})
})
