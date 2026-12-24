/** The refusal when a live hand-over run's writer cannot be confirmed: `{pid}` the marker's pid, `{reason}` why (a reason a retry can help carries its own "; run again"). */
export const HANDOVER_RUN_UNCONFIRMED_REFUSAL = 'could not confirm writer {pid}: {reason}'

/** The hint closing a reason a second run can clear (a start time read that failed, a marker still to be rewritten). */
const RUN_AGAIN_HINT = '; run again'

/** Why a hand-over run marker's writer cannot be told apart from another process holding its pid: `{platform}`. A platform that cannot read start times is the one reason a retry cannot pass. */
export const HANDOVER_RUN_UNCONFIRMED = {
	noStartTime: `the hand-over run marker records no start time${RUN_AGAIN_HINT}`,
	unreadableStartTime: `the start time of the run marker's process cannot be read${RUN_AGAIN_HINT}`,
	unreadablePlatform:
		'hand-over live-run check needs process start times, not readable on {platform}',
} as const

/** Why a rehearsal marker cannot tell whether its owner runs. */
export const REHEARSAL_RUN_UNKNOWN = {
	noMarker: 'no rehearsal marker',
	unparsable: 'the rehearsal marker does not parse: being written, or broken',
	noPid: 'the rehearsal marker names no pid',
	noStartTime: 'the rehearsal marker holds no start time to compare: pid {pid}',
	unusableStartTime:
		'the rehearsal marker holds a start time in a format that cannot be compared: pid {pid}',
	unreadableStartTime: 'the start time of pid {pid} cannot be read',
} as const
