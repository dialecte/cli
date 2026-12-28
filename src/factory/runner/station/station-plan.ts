import { dirname } from 'node:path'

import { STATIONS } from '../../../lib/stations/station-agents.constants.ts'
import { RUN_BUDGET } from '../run-budget.constants.ts'
import { permissionRuleOf } from './permission-rule.ts'
import { resolveTier } from './resolve-tier.ts'
import { stationPromptOf } from './station-prompt.ts'
import { isStationRefusal, stationRefusalOf } from './station-refusal.ts'
import {
	RUNNABLE_STATIONS,
	STATION_DENIED_COMMANDS,
	VERDICTS_BY_STATION,
} from './station-run.constants.ts'

import type { VendorId } from '../../../lib/models/model-tiers.types.ts'
import type { Prime } from '../../json-schema/generated/prime.schema.generated.ts'
import type { PinnedAgent } from '../runner.types.ts'
import type {
	RunnableStation,
	RunnerVocabulary,
	StationPlan,
	StationRunRefusal,
} from './station-run.types.ts'

/** The plan of the station the lot's walk names next, on a pinned agent row, or the refusal that says why not. */
export function stationPlanOf(params: {
	prime: Prime
	row: PinnedAgent
	vocabulary: RunnerVocabulary
	/** Every place a protected path is met at (`protectedFoldersOf`). */
	protectedFolders: readonly string[]
}): StationPlan | StationRunRefusal {
	const { prime, row, vocabulary, protectedFolders } = params
	const walk = prime.station
	if (walk?.kind !== 'station' || walk.station === null) return walkRefusalOf({ prime })
	const { station } = walk
	const envelope = STATIONS.find(function isNamed(definition) {
		return definition.name === station
	})
	if (envelope === undefined || !isRunnable(station)) {
		return stationRefusalOf({ refusal: 'station-without-envelope', values: { station } })
	}
	const definition = vocabulary.definitionOf(station)
	if (definition === undefined) {
		return stationRefusalOf({
			refusal: 'station-without-definition',
			values: { path: vocabulary.definitionPage, station },
		})
	}
	if (prime.worktree === null) {
		return stationRefusalOf({ refusal: 'no-worktree', values: { lot: prime.lot } })
	}
	const resolved = resolveTier({ profile: row.profile, tier: envelope.tier, vocabulary })
	if (isStationRefusal(resolved)) return resolved
	const verdicts = VERDICTS_BY_STATION[station]
	const vendor = vendorOf({ row, vocabulary })
	const lotFolder = dirname(prime.files.brief)
	return {
		lot: prime.lot,
		station,
		step: walk.step,
		round: walk.round,
		attempt: prime.attempt,
		worktree: prime.worktree,
		open: {
			how: 'new',
			config: {
				access: envelope.access,
				writeRoots: [prime.worktree],
				sandbox: 'none',
				mcpServers: [],
				allow: [],
				deny: stationDenyPatternsOf(),
			},
			resolved,
			requires: [],
			budget: RUN_BUDGET,
			permissionRule: permissionRuleOf({
				access: envelope.access,
				station,
				protectedFolders,
				worktree: prime.worktree,
				lotFolder,
			}),
		},
		prompt: stationPromptOf({ prime, station, definition, verdicts, form: 'session' }),
		printPrompt: stationPromptOf({ prime, station, definition, verdicts, form: 'print' }),
		verdicts,
		judges: vocabulary.judges(station),
		lotFolder,
		...(vendor !== undefined && { vendor }),
	}
}

/** The denied words of every station as the tool patterns of a session. */
export function stationDenyPatternsOf(): readonly string[] {
	return STATION_DENIED_COMMANDS.map(function patternOf(words) {
		return `Bash(${words}:*)`
	})
}

/** The refusal of a walk that names no station to run: a running one, or none. */
function walkRefusalOf(params: { prime: Prime }): StationRunRefusal {
	const { prime } = params
	if (prime.station?.kind === 'running') {
		return stationRefusalOf({
			refusal: 'station-running',
			values: { lot: prime.lot, following: prime.thenLine ?? prime.next ?? '' },
		})
	}
	return stationRefusalOf({
		refusal: 'no-station-to-run',
		values: { lot: prime.lot, next: prime.next ?? '' },
	})
}

function isRunnable(station: string): station is RunnableStation {
	return RUNNABLE_STATIONS.some(function isIt(name) {
		return name === station
	})
}

/** The vendor the row's profile serves, when its host entry serves exactly one. */
function vendorOf(params: {
	row: PinnedAgent
	vocabulary: RunnerVocabulary
}): VendorId | undefined {
	const host = params.vocabulary.hosts.find(function servesRow(entry) {
		return entry.agent === params.row.profile
	})
	return host?.vendors.length === 1 ? host.vendors[0] : undefined
}
