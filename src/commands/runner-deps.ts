import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { PRINT_AGENTS } from '../factory/runner/fallback/print-agents.constants.ts'
import { PINNED_AGENTS } from '../factory/runner/pinned-agents.constants.ts'
import { stationRefusalOf } from '../factory/runner/station/station-refusal.ts'
import { RUN_BOUNDS } from '../factory/runner/station/station-run.constants.ts'
import { ConfigRefusal } from '../lib/config/config-refusal.ts'
import { configRootOf } from '../lib/config/config-root-of.ts'
import { findExecutable } from '../lib/editor/find-executable.ts'
import { errorTextOf } from '../lib/error-reason.ts'
import { DECIMAL_PATTERN, STATION_WORD_LIMIT } from '../lib/events/station-event.constants.ts'
import { readStationRequest } from '../lib/events/station-event.ts'
import { isJudging } from '../lib/events/station-words.ts'
import { MONEY_DECIMAL_LIMIT } from '../lib/events/token-totals.constants.ts'
import { stationTokenTotal } from '../lib/events/token-totals.ts'
import { findPackageFolder } from '../lib/find-package-folder.ts'
import { readHooksFolder } from '../lib/git-hooks.ts'
import { MODEL_TIERS, VENDOR_HOSTS } from '../lib/models/model-tiers.constants.ts'
import { personalTiersOf } from '../lib/models/personal-tiers.ts'
import { escapeControlCharacters } from '../lib/print/print.ts'
import { programFingerprintOf } from '../lib/program-fingerprint.ts'
import { isInterrupted, onSignalExit } from '../lib/progress/interrupt-forwarding.ts'
import { runChild } from '../lib/progress/run-child.ts'
import { createSystemClock } from '../lib/progress/system-clock.ts'
import { STATIONS_FILE } from '../lib/skills/check-station-definitions.constants.ts'
import { readSections } from '../lib/skills/check-station-definitions.ts'
import { claudeModelAlias } from '../lib/stations/render-station-agent.ts'
import { lotPrime } from './lot-prime.ts'
import { lotStation } from './lot-station.ts'
import { primeAnswerOf, stationAnswerOf } from './runner-deps-answers.ts'

import type { RunnerDeps, RunnerVocabulary } from '../factory/runner/station/station-run.types.ts'

/** The sections of the stations page at `page`, read once on the first ask; none when the page cannot be read. */
function definitionsOf(params: { page: string }): RunnerVocabulary['definitionOf'] {
	let sections: ReturnType<typeof readSections> | undefined
	return function definitionOf(station) {
		if (sections === undefined) {
			try {
				sections = readSections(readFileSync(params.page, 'utf8'))
			} catch {
				sections = []
			}
		}
		return sections.find(function isNamed(section) {
			return section.name === station
		})?.lines
	}
}

/** The hooks folder of a worktree, as git reads it. */
export function hooksFolderAt(params: {
	worktree: string
}): ReturnType<RunnerDeps['hooksFolderAt']> {
	const { worktree } = params
	// no folder, no agent can start there: the run is refused further on
	if (!existsSync(worktree)) return undefined
	try {
		return readHooksFolder(worktree).folder
	} catch (error) {
		const why = errorTextOf(error)
		return stationRefusalOf({ refusal: 'hooks-folder-unreadable', values: { worktree, why } })
	}
}

/** What git and npm load in a worktree; a reading that throws is a refusal. */
function fingerprintAt(params: { worktree: string }): ReturnType<RunnerDeps['fingerprintAt']> {
	const { worktree } = params
	try {
		return programFingerprintOf({ worktree })
	} catch (error) {
		const why = errorTextOf(error)
		return stationRefusalOf({ refusal: 'fingerprint-unreadable', values: { worktree, why } })
	}
}

/** The deps of a run, built from the cli's own values: the factory imports none of them. */
export function defaultRunnerDeps(params: {
	env: NodeJS.ProcessEnv
	cwd: string
	out(line: string): void
}): RunnerDeps {
	const { env, cwd } = params
	const definitionPage = join(findPackageFolder(), STATIONS_FILE)
	const uid = process.getuid?.()
	return {
		prime: ({ lot, cwd: from }) =>
			primeAnswerOf({ lot, result: lotPrime({ cwd: from, argv: [lot, '--json'] }) }),
		station: ({ cwd: from, words, runner }) =>
			stationAnswerOf({
				result: lotStation({
					cwd: from,
					argv: [...words, '--json'],
					...(runner !== undefined && { runner }),
				}),
				words,
			}),
		vocabulary: {
			tiers: MODEL_TIERS,
			hosts: VENDOR_HOSTS,
			modelAlias: claudeModelAlias,
			judges: (station) => isJudging({ station }),
			wordLimit: STATION_WORD_LIMIT,
			moneyDecimals: MONEY_DECIMAL_LIMIT,
			decimalPattern: DECIMAL_PATTERN,
			tokenTotal: (tokens) => stationTokenTotal({ tokens }).value ?? 0,
			escape: (text) => escapeControlCharacters({ text }),
			definitionOf: definitionsOf({ page: definitionPage }),
			definitionPage,
		},
		tiersAt: ({ worktree }) => {
			// no folder, no settings: the run is refused further on, as for a lot without a worktree
			if (!existsSync(worktree)) return MODEL_TIERS
			try {
				return personalTiersOf({
					root: configRootOf({ cwd: worktree }),
					environment: env,
					home: homedir(),
					platform: process.platform,
				})
			} catch (error) {
				if (!(error instanceof ConfigRefusal)) throw error
				return stationRefusalOf({ refusal: 'settings-refused', values: { line: error.message } })
			}
		},
		hooksFolderAt,
		fingerprintAt,
		stationFaults: ({ cwd: from, words }) => {
			const read = readStationRequest({ argv: [...words], cwd: from })
			return 'faults' in read ? read.faults : []
		},
		findExecutable: ({ word }) => findExecutable({ word, searchPath: env.PATH, cwd }),
		runChild,
		rows: { acp: PINNED_AGENTS, print: PRINT_AGENTS },
		clock: createSystemClock(),
		stateHome: { environment: env, home: homedir() },
		platform: process.platform,
		...(uid !== undefined && { uid }),
		bounds: RUN_BOUNDS,
		onInterrupt: onSignalExit,
		interrupted: () => isInterrupted() !== undefined,
		out: params.out,
	}
}
