/**
 * A folder of a lot that is gone. A worktree removed under `lot close` is named in the reason that keeps the lot. A
 * repository that was moved (its store goes with it, the lots' identities still name the old path): `lot prune` and
 * `lot close --feature` list its lots and carry on with the other repositories, nothing of its lots moved.
 */
import { existsSync, realpathSync, renameSync, rmSync } from 'node:fs'
import { join, relative } from 'node:path'

import { createBriefWorkspace, writeStoreLot } from '../../test/brief-workspace.ts'
import { deadPid } from '../../test/dead-pid.ts'
import { recordingHost } from '../../test/land-lot.ts'
import { addLandingLot, cancelLot, landingLotOf } from '../../test/landing-lot.ts'
import { addLotWorktree } from '../../test/lot-keep-workspace.ts'
import { CLOSED_FEATURE, WORKTREE_PRUNE_COMMAND } from '../../test/lot-prune-workspace.constants.ts'
import {
	addRehearsalFolder,
	closedFeatureOf,
	closeFeatureArgumentsOf,
	cloneFateOf,
	lotPruneArgumentsOf,
	prunedItemsOf,
	prunedLotOf,
	pruneRunOf,
	recordedRoundOf,
} from '../../test/lot-prune-workspace.ts'
import { writeStoreListFile } from '../../test/lot-stores.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { createRecordingSpawner } from '../../test/worktree-pool.ts'
import { PRUNE_PLAN_TEXTS } from '../lib/cleanup/plan-lot-prune.constants.ts'
import { planLotPrune } from '../lib/cleanup/plan-lot-prune.ts'
import { LOT_DEFINITION } from '../lib/command-map/definitions/lot.constants.ts'
import { resultOf } from '../lib/command-result.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { runLotClose } from './lot-close.ts'
import { runLotPrune } from './lot-prune.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'
import type { LotPruneFacts } from '../lib/cleanup/lot-prune-facts.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The answer of `run`, or the message of what it threw (a verb must answer, never throw). */
function answerOrThrown<T>(run: () => T): T | CommandResult {
	try {
		return run()
	} catch (error) {
		return resultOf({ exitCode: -1, lines: [`thrown: ${(error as Error).message}`] })
	}
}

/**
 * The lot's repository moved once its lots are written: its store goes with it, every identity still names the old path.
 * The repository's new path and the store's.
 */
function moveRepository(lot: LandingLot): { repository: string; store: string } {
	const before = realpathSync(lot.workspace.repository)
	const inside = relative(before, realpathSync(lot.workspace.store))
	const repository = `${before}-moved`
	renameSync(before, repository)
	return { repository, store: join(repository, inside) }
}

/** The line a lot of a gone repository is listed with. */
function goneLine(lot: LandingLot): string {
	return `repository gone: ${lot.workspace.repository}`
}

describe('lot close: a worktree that is gone', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('1.5: a canceled lot, its worktree removed once it is decided -> kept, the folder named', () => {
		const workspace = createBriefWorkspace()
		const lot = addLotWorktree({ workspace, name: '0001-repo-stopped', state: 'canceled' })

		const result = runLotClose({
			host: recordingHost().host,
			cwd: workspace.repository,
			argv: [lot.name, '--json'],
			spawner: createRecordingSpawner().spawner,
			listProcesses: () => [],
			scratchRoots: [],
			afterDecisions: function removeWorktree() {
				rmSync(lot.worktree, { recursive: true, force: true })
			},
		})

		expect({ exitCode: result.exitCode, outcomes: JSON.parse(result.output) as unknown }).toEqual({
			exitCode: 1,
			outcomes: [
				{
					handover: lot.name,
					kept: `final record not kept: git rev-parse HEAD: no folder ${lot.worktree}`,
					keepKind: 'failed',
				},
			],
		})
	})
})

describe('lot prune: a repository that is gone', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('2.1: a working, a canceled and a simulated lot of it -> each listed with its state, no item, the repository named', () => {
		const working = landingLotOf()
		const canceled = addLandingLot({ lot: working, name: '0002-repo-y', branch: 'feat/y' })
		cancelLot(canceled)
		writeStoreLot({
			workspace: working.workspace,
			name: '0003-repo-simulated',
			scope: ['src/simulated.ts'],
			simulated: true,
			repository: working.workspace.repository,
		})
		const moved = moveRepository(working)

		const result = answerOrThrown(() =>
			runLotPrune(lotPruneArgumentsOf({ lot: working, argv: [], cwd: moved.repository })),
		)

		const gone = { landing: goneLine(working), items: [] }
		expect(pruneRunOf(result)).toEqual({
			exitCode: 0,
			output: {
				lots: [
					{ ...gone, lot: working.name, state: 'working', simulated: false },
					{ ...gone, lot: canceled.name, state: 'canceled', simulated: false },
					{ ...gone, lot: '0003-repo-simulated', state: 'working', simulated: true },
				],
				refused: [],
			},
		})
	})

	it('2.2: the planner, facts of a gone repository -> its lots with no item, the repository named', () => {
		const summary = {
			name: '0001-repo-x',
			lotFolder: '/ws/repo-moved/lots/0001-repo-x',
			state: 'committed' as const,
			simulated: false,
		}
		const facts: LotPruneFacts = { repositories: [{ missing: '/ws/repo', lots: [summary] }] }

		const plan = answerOrThrown(() => planLotPrune(facts))

		expect(plan).toStrictEqual({
			repositories: [
				{
					missing: '/ws/repo',
					lots: [
						{
							lot: '0001-repo-x',
							state: 'committed',
							landing: 'repository gone: /ws/repo',
							simulated: false,
							stale: undefined,
							items: [],
						},
					],
				},
			],
		})
	})

	it('2.3: --yes, the gone repository listed before a present one -> the present one’s items act on their own facts', () => {
		const gone = landingLotOf()
		const present = landingLotOf({ name: '0002-repo-y', branch: 'feat/y' })
		cancelLot(present)
		const moved = moveRepository(gone)
		writeStoreListFile({ stores: [present.workspace.store] })

		const result = answerOrThrown(() =>
			runLotPrune(
				lotPruneArgumentsOf({ lot: gone, argv: ['--all', '--yes'], cwd: moved.repository }),
			),
		)

		const items = prunedItemsOf({ result, lot: present.name })
		expect({
			exitCode: result.exitCode,
			listed: pruneRunOf(result).output.lots.map((lot) => lot.lot),
			presentWorktree: items[`worktree ${present.worktree}`]?.outcome,
			presentBranch: items[`branch ${present.branch}`]?.outcome,
			left: [present.worktree, gone.worktree].map((path) => existsSync(path)),
		}).toEqual({
			exitCode: 0,
			listed: [gone.name, present.name],
			presentWorktree: { removed: expect.any(String) },
			presentBranch: { kept: expect.stringContaining(present.branch), keepKind: 'lostWork' },
			left: [false, true],
		})
		expect(prunedLotOf({ result, lot: gone.name })?.landing).toBe(goneLine(gone))
	})

	it('2.4: without --json -> one line for the lot, exit 0, no trash of it read', () => {
		const lot = landingLotOf()
		const moved = moveRepository(lot)

		const result = answerOrThrown(() =>
			runLotPrune({
				...lotPruneArgumentsOf({ lot, argv: [], cwd: moved.repository }),
				argv: [],
			}),
		)

		expect({ exitCode: result.exitCode, output: result.output.trim() }).toEqual({
			exitCode: 0,
			output: `${lot.name} (working, ${goneLine(lot)})`,
		})
	})
})

describe('lot close --feature: a repository that is gone', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('2.5: a canceled lot of the feature with a throwaway -> listed, exit 1, worktree and throwaway untouched', () => {
		const bystander = landingLotOf()
		const lot = addLandingLot({
			lot: bystander,
			name: '0002-repo-alpha',
			branch: 'feat/alpha',
			feature: CLOSED_FEATURE,
		})
		const round = recordedRoundOf({
			lot,
			round: 1,
			changed: { 'src/0002-repo-alpha.ts': 'export const round = 1\n' },
		})
		cancelLot(lot)
		const moved = moveRepository(lot)
		const workspace = { ...lot.workspace, repository: moved.repository }

		const result = answerOrThrown(() =>
			runLotClose(
				closeFeatureArgumentsOf({
					lot: { ...lot, workspace },
					feature: CLOSED_FEATURE,
					scratchRoots: [],
				}),
			),
		)

		expect({
			exitCode: result.exitCode,
			output: closedFeatureOf(result).output,
			left: [lot.worktree, round.path].map((path) => existsSync(path)),
		}).toEqual({
			exitCode: 1,
			output: {
				open: [],
				lots: [
					{
						lot: lot.name,
						state: 'canceled',
						landing: goneLine(lot),
						simulated: false,
						items: [],
					},
				],
				clones: [],
			},
			left: [true, true],
		})
	})

	it('2.6: beside a present repository’s lot -> the present one’s worktree and clone closed; the gone lot’s dead clone kept, listed', () => {
		const bystander = landingLotOf()
		const gone = addLandingLot({
			lot: bystander,
			name: '0002-repo-alpha',
			branch: 'feat/alpha',
			feature: CLOSED_FEATURE,
		})
		cancelLot(gone)
		const other = landingLotOf()
		const present = addLandingLot({
			lot: other,
			name: '0003-repo-beta',
			branch: 'feat/beta',
			feature: CLOSED_FEATURE,
		})
		cancelLot(present)
		const moved = moveRepository(gone)
		writeStoreListFile({ stores: [moved.store] })
		const scratchRoot = realpathSync(temporaryFolder('dialecte-scratch-root-'))
		const goneClone = addRehearsalFolder({
			scratchRoot,
			name: 'dialecte-rehearse-gone',
			pid: deadPid(),
			handover: join(moved.store, gone.name),
		})
		const presentClone = addRehearsalFolder({
			scratchRoot,
			name: 'dialecte-rehearse-present',
			pid: deadPid(),
			handover: present.lotFolder,
		})

		const result = answerOrThrown(() =>
			runLotClose(
				closeFeatureArgumentsOf({
					lot: present,
					feature: CLOSED_FEATURE,
					scratchRoots: [scratchRoot],
				}),
			),
		)

		expect({
			exitCode: result.exitCode,
			clones: closedFeatureOf(result).output?.clones,
			presentClone: cloneFateOf({ result, clone: presentClone }),
			left: [present.worktree, presentClone, gone.worktree, goneClone].map((path) =>
				existsSync(path),
			),
		}).toEqual({
			exitCode: 1,
			clones: [
				{
					clone: goneClone,
					kept: expect.stringContaining(WORKTREE_PRUNE_COMMAND),
					keepKind: 'notTarget',
				},
			],
			presentClone: { removed: expect.any(String) },
			left: [false, false, true, true],
		})
	})
})

describe('lot help: a repository that is gone', () => {
	it('3.1: the prune and close --feature notes -> each names the gone-repository line and its exit code', () => {
		const line = `<lot> (<state>, ${fillMessage({
			template: PRUNE_PLAN_TEXTS.repositoryGone,
			values: { main: '<path>' },
		})})`

		const named = ['prune - ', 'close - --feature '].map((start) => {
			const note = LOT_DEFINITION.entry.notes?.find((one) => one.startsWith(start)) ?? ''
			const sentence = note.split('; ').find((one) => one.includes(line)) ?? ''
			return /exit \d/.exec(sentence)?.[0]
		})

		expect(named).toEqual(['exit 0', 'exit 1'])
	})
})
