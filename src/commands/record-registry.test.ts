/**
 * The review rounds' verbs say what their registries say: each row runs the verb in-process (a scratch store lot, a
 * scratch hand-over folder or repository) and compares the line it prints with the registry template filled (never
 * with a sentence).
 */
import { mkdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { createStationLot } from '../../test/lot-station-workspace.ts'
import { createScratchRepository, git, temporaryFolder } from '../../test/scratch-repository.ts'
import { setIdentityEffort, writeLotBrief } from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { verbPrefix } from '../lib/review-rounds/review-round-verbs.ts'
import {
	CAP_REFUSALS,
	CAP_SOURCE_EFFORT,
	CHOICE_LINES,
	CHOICE_REFUSALS,
	CHOICE_USAGE,
	DECIDE_LINES,
	DECIDE_REFUSALS,
	DECISIONS_FILE,
	FINDING_LINES,
	FINDING_REFUSALS,
	FINDING_USAGE,
	LEDGER_FILE,
	SNAPSHOT_LINES,
	SNAPSHOT_REFUSALS,
	WORKTREE_STATE_REFUSALS,
} from '../lib/review-rounds/review-rounds.constants.ts'
import { runRecordVerb } from './record.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** Noon, local time: the same calendar day whichever clock the date is read with. */
const NOW = new Date('2026-11-01T12:00:00')

/** A text of two lines, refused where one line is asked. */
const TWO_LINES = 'first\nsecond'

/** The id of the first finding of a folder's ledger. */
const FIRST_FINDING = 'R1-1'

/** An id the ledger does not hold. */
const UNKNOWN_FINDING = 'R9-9'

type Row = {
	label: string
	/** What the verb printed, and the lines the registry says it may print (the lot is named by its name or its folder). */
	outcome: () => { actual: string; accepted: string[] }
}

/** A hand-over folder named `lot`, made, outside every repository. */
function handoverFolder(): string {
	const folder = join(realpathSync(temporaryFolder('dialecte-registry-')), 'lot')
	mkdirSync(folder, { recursive: true })
	return folder
}

/** `lot finding <folder> --round <round> --severity nit --at a.ts:1 <text>` run from the folder's own place. */
function findingIn(params: { cwd: string; folder: string; round?: number; text: string }) {
	return runRecordVerb({
		verb: 'finding',
		cwd: params.cwd,
		argv: [
			params.folder,
			'--round',
			String(params.round ?? 1),
			'--severity',
			'nit',
			'--at',
			'a.ts:1',
			params.text,
		],
	})
}

/** A folder holding a ledger of one finding, `R1-1`. */
function folderWithFinding(): string {
	const folder = handoverFolder()
	findingIn({ cwd: folder, folder, text: 'a finding' })
	return folder
}

const ROWS: Row[] = [
	{
		label: 'CAP_REFUSALS.beyondCap',
		outcome() {
			const lot = createStationLot({ repositoryIsWorktree: true })
			setIdentityEffort({ lot, level: 'medium' })
			writeLotBrief({ lot, stepCount: 1 })
			const cap = 2
			return {
				actual: findingIn({ cwd: lot.cwd, folder: lot.lotFolder, round: cap + 1, text: 'past' })
					.output,
				accepted: [
					fillMessage({
						template: CAP_REFUSALS.beyondCap,
						values: {
							verb: verbPrefix('finding'),
							round: String(cap + 1),
							cap: String(cap),
							capSource: fillMessage({
								template: CAP_SOURCE_EFFORT,
								values: { effort: 'medium' },
							}),
							folder: lot.lotFolder,
						},
					}),
				],
			}
		},
	},
	{
		label: 'CHOICE_REFUSALS.notOneLine',
		outcome() {
			const folder = handoverFolder()
			return {
				actual: runRecordVerb({
					verb: 'choice',
					cwd: folder,
					argv: [folder, '--by', 'person-a', TWO_LINES],
				}).output,
				accepted: [
					fillMessage({ template: CHOICE_REFUSALS.notOneLine, values: { usage: CHOICE_USAGE } }),
				],
			}
		},
	},
	{
		label: 'CHOICE_LINES.written',
		outcome() {
			const folder = handoverFolder()
			return {
				actual: runRecordVerb({
					verb: 'choice',
					cwd: folder,
					argv: [folder, '--by', 'person-a', 'keep it'],
					now: NOW,
				}).output,
				accepted: [
					fillMessage({
						template: CHOICE_LINES.written,
						values: {
							verb: verbPrefix('choice'),
							by: 'person-a',
							path: join(folder, DECISIONS_FILE),
						},
					}),
				],
			}
		},
	},
	{
		label: 'FINDING_REFUSALS.notOneLine',
		outcome() {
			const folder = handoverFolder()
			return {
				actual: findingIn({ cwd: folder, folder, text: TWO_LINES }).output,
				accepted: [
					fillMessage({ template: FINDING_REFUSALS.notOneLine, values: { usage: FINDING_USAGE } }),
				],
			}
		},
	},
	{
		label: 'FINDING_LINES.open',
		outcome() {
			const folder = handoverFolder()
			return {
				actual: findingIn({ cwd: folder, folder, text: 'a finding' }).output.split('\n')[0],
				accepted: [
					fillMessage({
						template: FINDING_LINES.open,
						values: {
							verb: verbPrefix('finding'),
							id: FIRST_FINDING,
							path: join(folder, LEDGER_FILE),
						},
					}),
				],
			}
		},
	},
	{
		label: 'DECIDE_REFUSALS.unknownId',
		outcome() {
			const folder = folderWithFinding()
			return {
				actual: runRecordVerb({
					verb: 'decide',
					cwd: folder,
					argv: [folder, UNKNOWN_FINDING, 'open'],
				}).output,
				accepted: [
					fillMessage({
						template: DECIDE_REFUSALS.unknownId,
						values: { verb: verbPrefix('decide'), id: UNKNOWN_FINDING, known: FIRST_FINDING },
					}),
				],
			}
		},
	},
	{
		label: 'DECIDE_LINES.written',
		outcome() {
			const folder = folderWithFinding()
			return {
				actual: runRecordVerb({
					verb: 'decide',
					cwd: folder,
					argv: [folder, FIRST_FINDING, 'open'],
				}).output.split('\n')[0],
				accepted: [
					fillMessage({
						template: DECIDE_LINES.written,
						values: {
							verb: verbPrefix('decide'),
							id: FIRST_FINDING,
							written: 'open',
							path: join(folder, LEDGER_FILE),
						},
					}),
				],
			}
		},
	},
	{
		label: 'SNAPSHOT_REFUSALS.roundTaken',
		outcome() {
			const root = createScratchRepository({ 'a.ts': 'a\n' })
			const folder = handoverFolder()
			const taken = join(folder, 'round-1')
			mkdirSync(taken)
			return {
				actual: runRecordVerb({
					verb: 'snapshot',
					cwd: root,
					argv: [folder, '--round', '1'],
				}).output,
				accepted: [
					`${verbPrefix('snapshot')}: ${fillMessage({
						template: SNAPSHOT_REFUSALS.roundTaken,
						values: { path: taken, round: '1' },
					})}`,
				],
			}
		},
	},
	{
		label: 'SNAPSHOT_LINES.taken',
		outcome() {
			const root = createScratchRepository({ 'a.ts': 'a\n' })
			const folder = handoverFolder()
			return {
				actual: runRecordVerb({
					verb: 'snapshot',
					cwd: root,
					argv: [folder, '--round', '1'],
					now: NOW,
				}).output.split('\n')[0],
				accepted: [
					fillMessage({
						template: SNAPSHOT_LINES.taken,
						values: {
							verb: verbPrefix('snapshot'),
							round: '1',
							copied: '0',
							deleted: '0',
							base: git({ root, args: ['rev-parse', 'HEAD'] })
								.trim()
								.slice(0, 12),
							folder,
						},
					}),
				],
			}
		},
	},
	{
		label: 'WORKTREE_STATE_REFUSALS.insideRepository',
		outcome() {
			const root = createScratchRepository({ 'a.ts': 'a\n' })
			const folder = join(root, 'handover', 'lot')
			return {
				actual: findingIn({ cwd: root, folder, text: 'a finding' }).output,
				accepted: [
					`${verbPrefix('finding')}: ${fillMessage({
						template: WORKTREE_STATE_REFUSALS.insideRepository,
						values: { folder, top: git({ root, args: ['rev-parse', '--show-toplevel'] }).trim() },
					})}`,
				],
			}
		},
	},
]

describe('the review rounds verbs: the registries', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$label', ({ outcome }) => {
		const { actual, accepted } = outcome()

		expect(accepted).toContain(actual)
	})
})
