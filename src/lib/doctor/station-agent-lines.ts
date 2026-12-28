/** `dialecte doctor`: the station agent files against what `skills sync` would write now. */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { readRememberedVendor } from '../models/remembered-vendor.ts'
import { AGENT_SKILL_FOLDERS, MANIFEST_FILE } from '../skills/sync-skills.constants.ts'
import { readSyncManifest } from '../skills/sync-skills.ts'
import { planStationAgents } from '../stations/render-station-agent.ts'
import { stationAgentDetailOf, stationAgentFaultsOf } from '../stations/station-agent-faults.ts'
import { CLAUDE_AGENTS_FOLDER } from '../stations/station-agents.constants.ts'
import { STATION_AGENTS_SUBJECT as SUBJECT, SYNC_COMMAND } from './doctor.constants.ts'

import type { DoctorLine } from './doctor.types.ts'

/**
 * Only for a project whose manifest records station agents (synced for Claude Code, vendor anthropic). A file sync does not list is the user's
 * own: not compared.
 */
export function stationAgentLines(cwd: string): DoctorLine[] {
	const manifestFolder = join(cwd, AGENT_SKILL_FOLDERS.claude)
	if (!existsSync(join(manifestFolder, MANIFEST_FILE))) return []
	// only what a sync recorded: a project that never got agents, or dropped claude by hand, is not nagged
	const listed = readSyncManifest(manifestFolder).stationAgents ?? []
	if (listed.length === 0) return []
	const { vendor } = readRememberedVendor(cwd)
	if (planStationAgents({ vendor }).kind !== 'files') return []
	const detail = stationAgentDetailOf(stationAgentFaultsOf({ cwd, vendor }))
	if (detail === undefined)
		return [{ status: 'ok', subject: SUBJECT, detail: `${CLAUDE_AGENTS_FOLDER} in sync` }]
	return [{ status: 'warning', subject: SUBJECT, detail, fix: SYNC_COMMAND }]
}
