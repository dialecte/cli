/** The station agent files of a checkout against what a sync of `vendor` would write: the doctor and a start read it. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { AGENT_SKILL_FOLDERS } from '../skills/sync-skills.constants.ts'
import { readSyncManifest } from '../skills/sync-skills.ts'
import { planStationAgents } from './render-station-agent.ts'
import { CLAUDE_AGENTS_FOLDER } from './station-agents.constants.ts'

import type { VendorId } from '../models/model-tiers.types.ts'
import type { StationAgentFaults } from '../skills/skill-faults.types.ts'

/** A file the manifest does not list is the user's own: never stale. A vendor with no station agents has no fault. */
export function stationAgentFaultsOf(params: {
	cwd: string
	vendor: VendorId | undefined
}): StationAgentFaults {
	const { cwd } = params
	const faults: StationAgentFaults = { missing: [], stale: [] }
	const plan = planStationAgents({ vendor: params.vendor })
	if (plan.kind !== 'files') return faults
	const listed = readSyncManifest(join(cwd, AGENT_SKILL_FOLDERS.claude)).stationAgents ?? []
	for (const file of plan.files) {
		const path = join(cwd, CLAUDE_AGENTS_FOLDER, file.name)
		if (!existsSync(path)) faults.missing.push(file.name)
		else if (listed.includes(file.name) && readFileSync(path, 'utf8') !== file.content)
			faults.stale.push(file.name)
	}
	return faults
}

/** `.claude/agents` and what is wrong with it; undefined when nothing is. */
export function stationAgentDetailOf(faults: StationAgentFaults): string | undefined {
	const { missing, stale } = faults
	const parts = [
		...(stale.length ? [`holds stale ${stale.join(', ')}`] : []),
		...(missing.length ? [`lacks ${missing.join(', ')}`] : []),
	]
	return parts.length ? `${CLAUDE_AGENTS_FOLDER} ${parts.join('; ')}` : undefined
}
