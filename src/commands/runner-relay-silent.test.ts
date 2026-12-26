/**
 * The relay never drops a reader for staying silent: a reader that sends nothing for longer than the 1 000 ms a
 * client waits for a hello is still served the next live event and the end (design note D-4).
 */
import { eventually } from '../factory/runner/__tests__/chat-kit.ts'
import {
	closeOf,
	directRelayOf,
	rawFramesOf,
	rawReaderOf,
	textEventOf,
} from './__tests__/relay-direct.ts'

import { describe, expect, it } from 'vitest'

/** Silence longer than 1 000 ms. */
const SILENCE_MILLISECONDS = 1_500

describe('startRelay: a reader that sends nothing for longer than 1000 ms -> still served, the next event and the end, never closed early', () => {
	it.skipIf(process.platform === 'win32')(
		'a reader silent for 1.5 s after its hello -> open at the end of the silence, then the live event and ended',
		async () => {
			const direct = await directRelayOf()
			const reader = rawReaderOf({ address: direct.address })
			try {
				expect(direct.started).toHaveProperty('close')
				const joined = await eventually({
					check: () => rawFramesOf(reader).length > 0,
					milliseconds: 3_000,
				})
				expect(joined).toBe(true)

				await new Promise<void>((resolve) => setTimeout(resolve, SILENCE_MILLISECONDS))
				expect(reader.closed()).toBe(false)
				direct.double.emit(textEventOf('late'))
				const served = await eventually({
					check: () => rawFramesOf(reader).some((frame) => frame.type === 'event'),
					milliseconds: 3_000,
				})
				expect(served).toBe(true)
				await closeOf(direct)
				const ended = await eventually({
					check: () => rawFramesOf(reader).some((frame) => frame.type === 'ended'),
					milliseconds: 3_000,
				})

				expect(ended).toBe(true)
				expect(rawFramesOf(reader).map((frame) => frame.type)).toEqual(['hello', 'event', 'ended'])
			} finally {
				reader.destroy()
				await closeOf(direct)
				direct.home.dispose()
			}
		},
	)
})
