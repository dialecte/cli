import { CLOSE_WAIT_MILLISECONDS } from '../runner.constants.ts'

import type { RelayLimits } from './relay.types.ts'

/** Events the relay keeps in memory for a reader that joins late. */
export const RELAY_HISTORY_EVENTS = 5_000

/** A reader whose queued frames pass this many bytes is dropped. */
export const RELAY_READER_BUFFER_BYTES = 1_048_576

/** The longest line a reader may send, in bytes; a longer one is refused and drops that reader. */
export const RELAY_FRAME_LINE_LIMIT = 65_536

/** The longest socket address, in bytes (macOS allows 104). */
export const RELAY_ADDRESS_LIMIT = 100

/** How long a client waits for the hello of the relay it connected to, in milliseconds. */
export const RELAY_HELLO_WAIT_MILLISECONDS = 1_000

/** How long a client verb waits for the acknowledgement of a frame it sent, in milliseconds. */
export const RELAY_ACK_WAIT_MILLISECONDS = 5_000

/** A reader whose socket takes nothing for this long is dropped. */
export const RELAY_DRAIN_WAIT_MILLISECONDS = 5_000

/** A wait for a reader that fired this much after its time means the process was blocked: it is armed once more. */
export const RELAY_LATE_TIMER_MILLISECONDS = 100

/** How long the close of a relay waits in all for its readers to take what is queued. */
export const RELAY_BACKLOG_WAIT_MILLISECONDS = 30_000

/** The owner-only modes of the relay: the folder, then the socket. */
export const RELAY_FOLDER_MODE = 0o700
export const RELAY_SOCKET_MODE = 0o600

/** The folders under the state home that hold the relay's sockets. */
export const RELAY_FOLDER_SEGMENTS = ['dialecte', 'relay'] as const

/** The suffix of a socket's name, and of the session lock whose hash names it. */
export const RELAY_SOCKET_SUFFIX = '.sock'
export const RELAY_LOCK_SUFFIX = '.lock'

/** The bounds a relay keeps unless a case gives others. */
export const RELAY_LIMITS: RelayLimits = {
	historyEvents: RELAY_HISTORY_EVENTS,
	readerBufferBytes: RELAY_READER_BUFFER_BYTES,
	frameLineLimit: RELAY_FRAME_LINE_LIMIT,
	drainWaitMilliseconds: RELAY_DRAIN_WAIT_MILLISECONDS,
	closeWaitMilliseconds: CLOSE_WAIT_MILLISECONDS,
	backlogWaitMilliseconds: RELAY_BACKLOG_WAIT_MILLISECONDS,
}

/** What the relay answers, as the `line` of a refused frame (`{limit}` filled). */
export const RELAY_FRAME_REFUSALS = {
	'not-json': 'the line is not JSON',
	'not-a-frame': 'the line is not a prompt, cancel, answer or stop frame',
	'run-ending': 'the run is ending: no {what} is accepted',
	'line-too-long': 'the line is longer than {limit} bytes',
} as const

/** The id an acknowledgement carries when the frame it answers had none that could be read. */
export const RELAY_UNKNOWN_FRAME_ID = ''
