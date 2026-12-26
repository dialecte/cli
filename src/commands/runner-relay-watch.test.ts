/**
 * The relay's watch side on a station run (the owner-only socket, a stale one replaced, a platform with no relay, a
 * late reader, a reader before the start) and on a session double (readers that fail alone, a history cut at its
 * bound). The frames are written out here, never read from the constants under test.
 */
import { existsSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'

import {
	chunkTextsOf,
	END_TURN,
	eventually,
	summaryOf,
} from '../factory/runner/__tests__/chat-kit.ts'
import { FAKE_ADAPTER_VERSION } from '../factory/runner/__tests__/fake-agent-row.ts'
import { readerOf } from '../factory/runner/__tests__/relay-kit.ts'
import {
	addressBefore,
	eventFramesOf,
	frameWhere,
	runAddressOf,
	runReaderOf,
} from './__tests__/relay-case.ts'
import {
	closeOf,
	directRelayOf,
	rawFramesOf,
	rawReaderOf,
	textEventOf,
} from './__tests__/relay-direct.ts'
import { PATIENT_BOUNDS } from './__tests__/runner-verb-run.ts'
import { withStationCase } from './__tests__/station-case.ts'
import { turnGateOf } from './__tests__/turn-gate.ts'

import { describe, expect, it } from 'vitest'

import type { RelayReader } from '../factory/runner/__tests__/relay-kit.ts'
import type { RawReader } from './__tests__/relay-direct.ts'
import type { StationCase } from './__tests__/station-case.ts'
import type { Server } from 'node:net'

const SESSION = 'session-claude'
const AGENT_ROW = 'claude-agent-acp'
const ENDED = { type: 'ended', outcome: { kind: 'ended', stopReason: 'end_turn' }, exit: 0 }

/** The turn of a run that is refused before any prompt. */
const UNREACHED_TURN = { steps: [], end: END_TURN }

describe('runStation: a relay address with something at it -> a stale socket replaced and made 0600, anything else refused before any record', () => {
	it.skipIf(process.platform === 'win32')(
		'a stale socket at the address -> unlinked and listened at, the socket mode 0600, a reader gets its hello',
		async () => {
			const stale: Server[] = []
			let staleInode = -1
			const gate = turnGateOf()
			await withStationCase({
				station: 'test-writer',
				step: 1,
				bounds: PATIENT_BOUNDS,
				script: { turns: [{ steps: [gate.step], end: END_TURN }] },
				deps: ({ base }) => {
					const path = addressBefore({ home: base.stateHome.environment?.XDG_STATE_HOME ?? '' })
					const server = createServer()
					server.listen(path)
					staleInode = statSync(path).ino
					stale.push(server)
					return {}
				},
				check: async (run) => {
					let reader: RelayReader | undefined
					try {
						reader = await runReaderOf({ home: run.home.path, exceptInode: staleInode })
						const hello = await frameWhere({
							reader,
							isWanted: (frame) => frame.type === 'hello',
						})
						expect(hello).toMatchObject({ type: 'hello', sessionId: SESSION })
						const path = runAddressOf({ home: run.home.path })?.path ?? ''
						expect(existsSync(path) ? statSync(path).mode & 0o777 : undefined).toBe(0o600)
						expect(statSync(path).ino).not.toBe(staleInode)
					} finally {
						reader?.close()
						gate.release()
						await run.running.catch(() => undefined)
						for (const server of stale) server.close()
					}
				},
			})
		},
	)

	it.skipIf(process.platform === 'win32')(
		'a regular file at the address -> relay-folder-unsafe naming the path, nothing recorded, the file kept, the lock gone',
		async () => {
			let at = ''
			await withStationCase({
				station: 'test-writer',
				step: 1,
				script: { turns: [UNREACHED_TURN] },
				deps: ({ base }) => {
					at = addressBefore({ home: base.stateHome.environment?.XDG_STATE_HOME ?? '' })
					writeFileSync(at, 'not a socket')
					return {}
				},
				check: async (run) => {
					const answer = await run.running

					expect(answer).toMatchObject({ refusal: 'relay-folder-unsafe' })
					expect((answer as { line: string }).line).toMatch(
						new RegExp(
							`^the relay folder ${run.home.path}/dialecte/relay is not a folder of this user's alone: `,
						),
					)
					expect(run.recorded()).toEqual([])
					expect(statSync(at).isFile()).toBe(true)
					expect(run.locks()).toEqual([])
				},
			})
		},
	)
})

describe('runStation: a platform with no relay -> relay-not-on-this-platform, no agent started', () => {
	it('platform win32 injected -> the refusal naming win32, nothing recorded, the agent never started', async () => {
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script: { turns: [UNREACHED_TURN] },
			deps: () => ({ platform: 'win32' }),
			check: async (run) => {
				const answer = await run.running

				expect(answer).toEqual({
					refusal: 'relay-not-on-this-platform',
					line: 'no relay on win32 yet: a run needs one to answer its permissions',
				})
				expect(run.recorded()).toEqual([])
				expect(run.fake.pid()).toBeUndefined()
			},
		})
	})
})

describe('runStation: a reader that joins late -> hello, the history in order, live events, one ended frame, the socket gone', () => {
	it.skipIf(process.platform === 'win32')(
		'a reader after two chunks -> the hello naming the run, the events from seq 1 gap-free with the two chunks first, the live end, ended exit 0',
		async () => {
			const gate = turnGateOf()
			await withStationCase({
				station: 'test-writer',
				step: 1,
				bounds: PATIENT_BOUNDS,
				script: {
					turns: [
						{
							steps: [{ kind: 'chunk', text: 'one' }, { kind: 'chunk', text: 'two' }, gate.step],
							end: END_TURN,
						},
					],
				},
				check: async (run) => {
					const early = await runReaderOf({ home: run.home.path })
					let late: RelayReader | undefined
					try {
						const earlyHello = await frameWhere({
							reader: early,
							isWanted: (frame) => frame.type === 'hello',
						})
						expect(earlyHello).toMatchObject({ type: 'hello' })
						const twoChunks = await eventually({
							check: () =>
								chunkTextsOf(eventFramesOf(early).map((frame) => frame.event)).length >= 2,
						})
						expect(twoChunks).toBe(true)
						late = await runReaderOf({ home: run.home.path })
						const lateHello = await frameWhere({
							reader: late,
							isWanted: (frame) => frame.type === 'hello',
						})
						expect(lateHello).toMatchObject({ type: 'hello' })
						gate.release()
						const ended = await frameWhere({
							reader: late,
							isWanted: (frame) => frame.type === 'ended',
							milliseconds: 8_000,
						})
						expect(ended).toEqual(ENDED)
						await assertLateReader({ run, late })
					} finally {
						early.close()
						late?.close()
						gate.release()
						await run.running.catch(() => undefined)
					}
				},
			})
		},
	)
})

async function assertLateReader(params: { run: StationCase; late: RelayReader }): Promise<void> {
	const { run, late } = params
	const report = await run.running
	const path = runAddressOf({ home: run.home.path })?.path ?? ''
	const events = eventFramesOf(late)
	expect(late.frames()[0]).toEqual({
		schema: 1,
		type: 'hello',
		sessionId: SESSION,
		agentPin: `${AGENT_ROW}@${FAKE_ADAPTER_VERSION}`,
		lot: run.lot.name,
		station: 'test-writer',
		step: 1,
		round: null,
		run: (report as { run: string }).run,
		historyCut: 0,
	})
	expect(events.map((frame) => frame.seq)).toEqual(events.map((_, index) => index + 1))
	expect(events.map((frame) => summaryOf(frame.event))).toEqual([
		'prompt-started:runner',
		'update:agent_message_chunk',
		'update:agent_message_chunk',
		'prompt-ended:ended',
	])
	expect(chunkTextsOf(events.map((frame) => frame.event))).toEqual(['one', 'two'])
	expect(late.frames().map((frame) => frame.type)).toEqual([
		'hello',
		'event',
		'event',
		'event',
		'event',
		'ended',
	])
	expect(existsSync(path)).toBe(false)
}

describe('runStation: a reader before the start is recorded -> refused, the relay listening only after the start', () => {
	it.skipIf(process.platform === 'win32')(
		'a connect issued while deps.station records the start -> no socket then, no frame ever; a reader after the start gets its hello',
		async () => {
			const seen: { existed?: boolean; early?: RelayReader } = {}
			const gate = turnGateOf()
			await withStationCase({
				station: 'test-writer',
				step: 1,
				bounds: PATIENT_BOUNDS,
				script: { turns: [{ steps: [gate.step], end: END_TURN }] },
				deps: ({ base }) => ({
					station: (call) => {
						if (call.words[1] === 'start') {
							const address = runAddressOf({
								home: base.stateHome.environment?.XDG_STATE_HOME ?? '',
							})
							seen.existed = address === undefined ? undefined : existsSync(address.path)
							if (address !== undefined) seen.early = readerOf({ address })
						}
						return base.station(call)
					},
				}),
				check: async (run) => {
					const later = await runReaderOf({ home: run.home.path })
					try {
						const hello = await frameWhere({
							reader: later,
							isWanted: (frame) => frame.type === 'hello',
						})
						expect(hello).toMatchObject({ type: 'hello', sessionId: SESSION })
						expect(seen.existed).toBe(false)
						expect(seen.early?.frames() ?? []).toEqual([])
					} finally {
						later.close()
						seen.early?.close()
						gate.release()
						await run.running.catch(() => undefined)
					}
				},
			})
		},
	)
})

const BIG_EVENT_BYTES = 100_000
const BIG_EVENTS = 40

describe('startRelay: a slow, gone or over-long reader -> dropped alone, every other reader gets every frame and the end', () => {
	it.skipIf(process.platform === 'win32').each<{
		name: string
		prepare(bad: RawReader): void
		settle(bad: RawReader): void
	}>([
		{
			name: 'a reader that stops reading while 4 MB of events pass -> closed by the relay, not given the end',
			prepare: (bad) => bad.pause(),
			settle: (bad) => bad.resume(),
		},
		{
			name: 'a reader that closes its end -> gone, the others unaffected',
			prepare: (bad) => bad.destroy(),
			settle: () => undefined,
		},
		{
			name: 'a reader that sends a line of 70 KiB -> closed by the relay, its input never passed on',
			prepare: (bad) =>
				bad.write(`{"type":"prompt","id":"p1","text":"${'a'.repeat(70 * 1024)}"}\n`),
			settle: () => undefined,
		},
	])('$name', async ({ prepare, settle }) => {
		const direct = await directRelayOf()
		const readers: RawReader[] = []
		try {
			expect(direct.started).toHaveProperty('close')
			const bad = rawReaderOf({ address: direct.address })
			const good = rawReaderOf({ address: direct.address })
			readers.push(bad, good)
			const joined = await eventually({
				check: () => rawFramesOf(bad).length > 0 && rawFramesOf(good).length > 0,
				milliseconds: 3_000,
			})
			expect(joined).toBe(true)

			prepare(bad)
			for (let seq = 1; seq <= BIG_EVENTS; seq += 1) {
				direct.double.emit(textEventOf('x'.repeat(BIG_EVENT_BYTES)))
				const held = await eventually({
					check: () => eventsHeldBy(good) >= seq,
					milliseconds: 4_000,
				})
				expect(held).toBe(true)
			}
			settle(bad)
			const droppedBad = await eventually({ check: () => bad.closed(), milliseconds: 4_000 })
			expect(droppedBad).toBe(true)
			await closeOf(direct)
			const ended = await eventually({
				check: () => rawFramesOf(good).some((frame) => frame.type === 'ended'),
				milliseconds: 6_000,
			})
			expect(ended).toBe(true)
			const frames = rawFramesOf(good)

			expect(rawFramesOf(bad).some((frame) => frame.type === 'ended')).toBe(false)
			expect(frames.map((frame) => frame.type)).toEqual([
				'hello',
				...Array.from({ length: BIG_EVENTS }, () => 'event'),
				'ended',
			])
			expect(frames.flatMap((frame) => (frame.type === 'event' ? [frame.seq] : []))).toEqual(
				Array.from({ length: BIG_EVENTS }, (_, index) => index + 1),
			)
			expect(frames.at(-1)).toEqual(ENDED)
			expect(direct.outside).toEqual([])
			expect(direct.stops).toEqual([])
			expect(direct.double.prompts).toEqual([])
		} finally {
			for (const reader of readers) reader.destroy()
			await closeOf(direct)
			direct.home.dispose()
		}
	})
})

/** How many `event` frames a raw reader's text holds so far. */
function eventsHeldBy(reader: RawReader): number {
	return reader.text().split('"type":"event"').length - 1
}

describe('startRelay: a history past its bound -> the oldest events cut and counted, the rest in order', () => {
	it.skipIf(process.platform === 'win32')(
		'a history bound of 3 and five events before the reader -> historyCut 2, the events seq 3 to 5',
		async () => {
			const direct = await directRelayOf({ limits: { historyEvents: 3 } })
			const reader = readerOf({ address: direct.address })
			try {
				expect(direct.started).toHaveProperty('close')
				for (const text of ['e1', 'e2', 'e3', 'e4', 'e5']) direct.double.emit(textEventOf(text))
				const hello = await reader.waitFor({ type: 'hello', ms: 3_000 })
				await eventually({
					check: () => eventFramesOf(reader).length >= 3,
					milliseconds: 3_000,
				})
				const events = eventFramesOf(reader)

				expect(hello).toMatchObject({ type: 'hello', historyCut: 2 })
				expect(events.map((frame) => frame.seq)).toEqual([3, 4, 5])
				expect(chunkTextsOf(events.map((frame) => frame.event))).toEqual(['e3', 'e4', 'e5'])
			} finally {
				reader.close()
				await closeOf(direct)
				direct.home.dispose()
			}
		},
	)
})
