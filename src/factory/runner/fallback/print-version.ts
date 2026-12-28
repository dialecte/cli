/** The version of the print agent, asked before a run: one too old to bound its file tools is refused. */
import { DIALECTE_RUNNER_AGENT_ENV } from '../station/run-station.constants.ts'
import { stationRefusalOf } from '../station/station-refusal.ts'
import { PRINT_VERSION_LINE, PRINT_VERSION_STALL_MILLISECONDS } from './print-agents.constants.ts'

import type { StationRunRefusal } from '../station/station-run.types.ts'
import type { PrintVersionQuestion } from './print-agent.types.ts'

/** The version of the print agent, or the refusal of one too old or with no readable version. */
export async function printVersionOf(
	params: PrintVersionQuestion,
): Promise<string | StationRunRefusal> {
	const { version, refusal } = await printVersionAnswerOf(params)
	return refusal ?? version
}

/** The answer whole: a version too old is named beside its refusal. */
export async function printVersionAnswerOf(
	params: PrintVersionQuestion,
): Promise<
	| { version: string; refusal?: undefined }
	| { version: string | undefined; refusal: StationRunRefusal }
> {
	const { agent, cwd, clock } = params
	const { command, minimumVersion: minimum } = agent
	const child = await params.runChild({
		command,
		args: [...agent.args, '--version'],
		cwd,
		environment: { ...agent.env, [DIALECTE_RUNNER_AGENT_ENV]: '1' },
		clock,
		watchdog: { stallAfter: PRINT_VERSION_STALL_MILLISECONDS },
	})
	const isAnswered = child.exitCode === 0 && child.stalled === undefined
	const version = isAnswered ? lowestVersionIn(child.output) : undefined
	if (version === undefined) {
		const refusal = stationRefusalOf({
			refusal: 'print-version-unreadable',
			values: { command },
		})
		return { version, refusal }
	}
	if (compareVersions(version, minimum) < 0) {
		const refusal = stationRefusalOf({
			refusal: 'print-version-too-old',
			values: { command, version, minimum },
		})
		return { version, refusal }
	}
	return { version }
}

/** The lowest version any line starts with: the answer merges both streams, so a newer one may be announced first. */
function lowestVersionIn(output: string): string | undefined {
	return output.match(PRINT_VERSION_LINE)?.sort(compareVersions)[0]
}

/** Numeric collation orders each dotted part as a number. */
function compareVersions(first: string, second: string): number {
	return first.localeCompare(second, 'en', { numeric: true })
}
