/** The lanes of an orchestrator state, pure. */
import type {
	OrchestratorState,
	OrchestratorStateLane,
} from '../../factory/json-schema/generated/orchestrator-state.schema.generated.ts'
import type {
	CandidateLanesParams,
	InitialOrchestratorStateParams,
	LaneSetParams,
	SessionAppendedParams,
} from './orchestrator.types.ts'

/** The state of a workspace nothing ran in yet: one running lane per repository, named by its path. */
// dialecte-allow duplicate-read: builds a first state in memory; writeOrchestratorState replaces the files
export function initialOrchestratorState(
	params: InitialOrchestratorStateParams,
): OrchestratorState {
	return {
		schema: 1,
		workspace: params.workspace,
		updatedAt: params.now.toISOString(),
		lanes: params.repositories.map((repository) =>
			newLane({ name: repository, repos: [repository] }),
		),
		lots: [],
		runs: [],
		runners: [],
		held: [],
		waitingOnYou: [],
		prs: [],
		next: [],
		seen: [],
	}
}

/** The lanes with the named one holding exactly `repos`, every other field kept, a new name added last. */
export function lanesWithRepositories(params: LaneSetParams): {
	lanes: readonly OrchestratorStateLane[]
	lane: OrchestratorStateLane
} {
	const { lanes, name, repos } = params
	const found = lanes.find((lane) => lane.name === name)
	if (found === undefined) {
		const lane = newLane({ name, repos })
		return { lanes: [...lanes, lane], lane }
	}
	const same = JSON.stringify(found.repos) === JSON.stringify(repos)
	const lane = same ? found : { ...found, repos }
	return { lanes: replacedLanes({ lanes, found, lane }), lane }
}

/** The lanes with the session holding `found`: appended unless it already holds it. */
export function lanesWithSession(params: SessionAppendedParams): {
	lanes: readonly OrchestratorStateLane[]
	lane: OrchestratorStateLane
} {
	const { lanes, found, session } = params
	const sessions = found.sessions ?? []
	const holds = sessions.at(-1)?.id === session.id
	const lane = holds ? found : { ...found, sessions: [...sessions, session] }
	return { lanes: replacedLanes({ lanes, found, lane }), lane }
}

/** The lanes a caller means: the named one, else those holding its repository, else every lane. */
export function candidateLanes(params: CandidateLanesParams): readonly OrchestratorStateLane[] {
	const { lanes, name, repository } = params
	if (name !== undefined) return lanes.filter((lane) => lane.name === name)
	if (repository === undefined) return lanes
	return lanes.filter((lane) => lane.repos.includes(repository))
}

function replacedLanes(params: {
	lanes: readonly OrchestratorStateLane[]
	found: OrchestratorStateLane
	lane: OrchestratorStateLane
}): readonly OrchestratorStateLane[] {
	return params.lanes.map((lane) => (lane === params.found ? params.lane : lane))
}

function newLane(params: { name: string; repos: readonly string[] }): OrchestratorStateLane {
	return {
		name: params.name,
		repos: params.repos,
		holds: [],
		owns: [],
		mode: 'running',
		plan: '',
		queue: [],
	}
}
