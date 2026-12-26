/** The words of a `next` line the player reads, and its bounds. */

/** The placeholder a person's line holds: who decides. */
export const PERSON_PLACEHOLDER = '<who>'

/** A placeholder offering words, `<a|b>`; its first group holds them. */
export const OFFERED_WORDS_PATTERN = /^<([^<>]*\|[^<>]*)>$/

/** What a word of a runnable command never holds: a placeholder left unfilled, or a chain of commands. */
export const NOT_RUNNABLE_PATTERN = /[<>]|&&/

/** The command words after which the agent does a station's work. */
export const STATION_START_VERB = 'lot station start'

/** The command words that run a lot's station on an agent. */
export const RUNNER_RUN_WORDS = ['runner', 'run'] as const

/** The command words that land a lot: what is not committed is committed first. */
export const LAND_VERB = 'lot land'

/** A bound against a `next` that never ends: a walk of one step takes 17 turns. */
export const MAX_TURNS = 40

/** The words of the failure of a walk whose commands all passed and whose host left a call unanswered. */
export const HOST_UNANSWERED = 'the host could not answer'

/** What a failure says in place of the unanswered calls when the fake host's state cannot be read. */
export const HOST_STATE_UNREAD = "the host's state could not be read"
