/**
 * The card's `usage` row data (33L0 section 8, D7): the lot folder's station runs through the shared read, summed as
 * the report sums them. File reads only: no git, no child process in this module or what it imports.
 */
import { lotFolderOf } from '../store/lot-folder.ts'
import { agentTimeOf } from './attribute-steps.ts'
import { readStationRuns } from './read-station-runs.ts'

import type { HandoverUsage } from '../handover/handover.types.ts'

/**
 * The usage of a hand-over folder that is a lot folder holding at least one station event, read from its
 * `events.jsonl` only (no process, no git); undefined for any other folder.
 */
export function readHandoverUsage(params: { folder: string }): HandoverUsage | undefined {
	const lotFolder = lotFolderOf({ folder: params.folder })
	if (lotFolder === undefined) return undefined
	// the status of a run without its end plays no part in the usage
	const { stationRuns, summary } = readStationRuns({ lotFolder })
	if (stationRuns.length === 0) return undefined
	return {
		tokens: summary.tokens,
		agents: summary.agents.length,
		runs: summary.runs.length,
		// the report's figure: a run still open counts to the time the card is read
		agentTime: agentTimeOf({ stationRuns, openUntil: Date.now() }),
		money: summary.money,
	}
}
