/** The command of a gate record's mode, and whether a word is a record mode at all. */

import { GATE_RECORD_MODES, RECORD_MODE_COMMANDS } from './gate-records.constants.ts'

import type { GateRecordMode } from './gate-records.types.ts'

/** The command that writes a record of `mode` (`gate --fast`, `contrib`, ...): what a reuse note names. */
export function recordCommandOf(params: { mode: GateRecordMode }): string {
	return RECORD_MODE_COMMANDS[params.mode]
}

/** Whether `value` is one of the modes a gate record is written in (read from the recorded list of modes). */
export function isGateRecordMode(params: { value: string }): params is { value: GateRecordMode } {
	return GATE_RECORD_MODES.some((mode) => mode === params.value)
}
