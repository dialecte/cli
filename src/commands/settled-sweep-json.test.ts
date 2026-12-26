/**
 * What `lot start` and `lot close` say of a sweep that cannot do all of its work, and where each says it under
 * `--json`: a start in its own keys, a close on standard error beside its bare array. Neither verb's exit code nor its
 * own result ever changes.
 */
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { ENOUGH } from '../../test/disk-floor.constants.ts'
import { AGED } from '../../test/landing-lot.constants.ts'
import {
	addLandingLot,
	closeArgumentsOf,
	landingLotOf,
	writeLandedFact,
} from '../../test/landing-lot.ts'
import { landingHostOf } from '../../test/landing-repository.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import {
	besideDamaged,
	closedArrayOf,
	landedLotOf,
	lotsOf,
	oneLeft,
	rewriteIdentity,
	startBeside,
	startSeamsOf,
	targetOf,
	workspaceOf,
} from '../../test/settled-lots.ts'
import { linesWritten, spyStreams } from '../../test/stream-spies.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { PRUNE_PLAN_TEXTS } from '../lib/cleanup/plan-lot-prune.constants.ts'
import {
	SWEEP_FAILED,
	SWEEP_KIND_LABELS,
	SWEEP_LEFT_LINE,
	SWEEP_LEFT_REASON,
	SWEEP_LINE,
	SWEEP_LINE_NONE_KEPT,
	SWEEP_OUTSIDE_FAILED,
	SWEEP_OUTSIDE_LINE,
	SWEEP_OUTSIDE_NOT_COUNTED,
	SWEEP_RECLAIM_FAILED,
	SWEEP_REASON_COUNT,
} from '../lib/cleanup/sweep-settled.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { WORKTREES_FOLDER } from '../lib/workspace.constants.ts'
import { runLotClose } from './lot-close.ts'
import { START_DISK_UNKNOWN } from './lot-start.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'
import type { SweptRun } from '../lib/cleanup/sweep-settled.types.ts'

const GONE_REPOSITORY = '/nowhere/gone-repository'
const [FAILED_PREFIX] = SWEEP_FAILED.split('{message}')
const [SWEPT_PREFIX] = SWEEP_LINE.split('{n}')
const [OUTSIDE_PREFIX] = SWEEP_OUTSIDE_LINE.split('{k}')

afterEach(function restoreEnvironment() {
	vi.restoreAllMocks()
	vi.unstubAllEnvs()
})

/** What one verb answered, and the lines about the sweep it said on either stream. */
type Said = { exitCode: number; output: string; about: string[] }

/** The lines of `lines` a sweep wrote, a lot it left named by its reason. */
function aboutSweep(lines: readonly string[]): string[] {
	const lefts = [SWEEP_LEFT_REASON, PRUNE_PLAN_TEXTS.repositoryGone].map(
		(template) => `: ${template.split('{')[0]}`,
	)
	return lines.filter(
		(line) =>
			[FAILED_PREFIX, SWEPT_PREFIX, OUTSIDE_PREFIX].some((prefix) => line.startsWith(prefix)) ||
			lefts.some((left) => line.includes(left)),
	)
}

/** `lot close <named>`, aged; `--json` when asked. */
function closing(params: { named: LandingLot; json: boolean }): Said {
	const { named, json } = params
	const { stderr } = spyStreams()
	const given = closeArgumentsOf({ lot: named, names: [], host: landingHostOf({}).host })
	const argv = [named.name, ...(json ? ['--json'] : [])]
	const { exitCode, output } = runLotClose({ ...given, argv, now: AGED })
	return { exitCode, output, about: aboutSweep(json ? linesWritten(stderr) : output.split('\n')) }
}

/** `lot start` of a new lot beside `lot`; `--json` when asked, `free` the disk's reading. */
function starting(params: {
	lot: LandingLot
	json: boolean
	free: number | undefined
	extra: string[]
}): Said {
	const { lot, json, free, extra } = params
	const { stderr } = spyStreams()
	const { exitCode, output } = startBeside({
		lot,
		seams: startSeamsOf({ free, processes: [] }).seams,
		name: 'lot-b',
		extra: [...(json ? ['--json'] : []), ...extra],
	})
	return { exitCode, output, about: aboutSweep(json ? linesWritten(stderr) : output.split('\n')) }
}

/** The object a `--json` start printed. */
function objectOf(said: Said): Record<string, unknown> {
	return JSON.parse(said.output) as Record<string, unknown>
}

/** The lots `swept` says a `--json` start decided; undefined for a text answer or no such key. */
function candidatesOf(said: Said): string[] | undefined {
	if (!said.output.startsWith('{')) return undefined
	return (objectOf(said).swept as SweptRun | undefined)?.candidates
}

/** A second landed lot in the store of `lot`, its worktree dirty with one new file. */
function dirtyBeside(lot: LandingLot): { reason: string } {
	const dirty = targetOf({ lot, later: [] })
	writeLandedFact({ lot: dirty, tip: dirty.tip })
	writeFiles({ root: dirty.worktree, files: { 'src/notes.ts': 'export const notes = 1\n' } })
	return { reason: `dirty: 1 path(s) git status lists in ${dirty.worktree}` }
}

describe('a lot whose records cannot be read', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('`sweepOf`, a damaged lot folder beside a settled lot → lot start names it, the other closed', () => {
		const { lot, left } = besideDamaged()

		const said = starting({ lot, json: false, free: ENOUGH, extra: [] })

		const { unreadable } = SWEEP_KIND_LABELS
		expect({ ...said, output: '', stands: existsSync(lot.worktree) }).toEqual({
			exitCode: 0,
			output: '',
			about: [oneLeft(unreadable), fillMessage({ template: SWEEP_LEFT_LINE, values: left })],
			stands: false,
		})
	})

	it('`sweepOf`, a damaged lot folder under lot start --json → in leftLots, counted by kind alone', () => {
		const { lot, left } = besideDamaged()

		const { swept } = objectOf(starting({ lot, json: true, free: ENOUGH, extra: [] }))

		expect(swept).toStrictEqual({
			candidates: [lot.name],
			closed: [{ lot: lot.name, item: 'worktree', path: lot.worktree }],
			kept: [],
			hostUnread: [],
			leftLots: [left],
			reclaimed: [],
			counts: { kinds: { unreadable: 1 }, texts: {} },
		})
	})
})

describe('a landed lot of a removed repository', { timeout: STORE_CASE_TIMEOUT }, () => {
	/** A landed lot, and a second one whose identity names a repository that is gone. */
	function besideGone(): { lot: LandingLot; left: { lot: string; reason: string } } {
		const lot = landedLotOf()
		const gone = targetOf({ lot, later: [] })
		writeLandedFact({ lot: gone, tip: gone.tip })
		rewriteIdentity({ lot: gone, fields: { repository: GONE_REPOSITORY } })
		const values = { main: GONE_REPOSITORY }
		const reason = fillMessage({ template: PRUNE_PLAN_TEXTS.repositoryGone, values })
		return { lot, left: { lot: gone.name, reason } }
	}

	function goneLine(closed: number): string {
		const reasons = fillMessage({
			template: SWEEP_REASON_COUNT,
			values: { count: '1', reason: 'repository gone' },
		})
		const values = { n: String(closed + 1), c: String(closed), m: '1', reasons, o: '0' }
		return fillMessage({ template: SWEEP_LINE, values })
	}

	it.each([
		{
			verb: 'lot start',
			run: (lot: LandingLot) => starting({ lot, json: false, free: ENOUGH, extra: [] }),
			answerOf: () => [] as unknown,
			expectedOf: () => [] as unknown[],
			closed: 1,
			lots: 3,
		},
		{
			verb: 'lot close',
			run: (lot: LandingLot) => closing({ named: lot, json: true }),
			answerOf: (said: Said) => JSON.parse(said.output) as unknown,
			expectedOf: closedArrayOf,
			closed: 0,
			lots: 2,
		},
	])(
		"$verb beside it → the removed repository's lot named and counted, the sweep goes on",
		({ run, answerOf, expectedOf, closed, lots }) => {
			const { lot, left } = besideGone()

			const said = run(lot)

			expect({
				exitCode: said.exitCode,
				answer: answerOf(said),
				about: said.about,
				stands: existsSync(lot.worktree),
				lots: lotsOf(lot).length,
			}).toStrictEqual({
				exitCode: 0,
				answer: expectedOf(lot),
				about: [goneLine(closed), fillMessage({ template: SWEEP_LEFT_LINE, values: left })],
				stands: false,
				lots,
			})
		},
	)

	it('lot start --json beside it → in leftLots, counted repositoryGone', () => {
		const { lot, left } = besideGone()

		const { swept } = objectOf(starting({ lot, json: true, free: ENOUGH, extra: [] }))

		expect(swept).toStrictEqual({
			candidates: [lot.name],
			closed: [{ lot: lot.name, item: 'worktree', path: lot.worktree }],
			kept: [],
			hostUnread: [],
			leftLots: [left],
			reclaimed: [],
			counts: { kinds: { repositoryGone: 1 }, texts: {} },
		})
	})
})

describe('a sweep whose reclaim fails', { timeout: STORE_CASE_TIMEOUT }, () => {
	/** A landed lot and a dirty one, beside a folder that looks like a repository and is none. */
	function besideBroken(): { lot: LandingLot; reason: string; failure: RegExp } {
		const lot = landedLotOf()
		const { reason } = dirtyBeside(lot)
		const gitFolder = join(workspaceOf(lot), 'broken', '.git')
		mkdirSync(gitFolder, { recursive: true })
		writeFileSync(join(gitFolder, 'HEAD'), 'no ref\n')
		const [prefix] = SWEEP_RECLAIM_FAILED.split('{message}')
		return { lot, reason, failure: new RegExp(`^${prefix}git worktree list`) }
	}

	it.each([
		{ json: false, told: ['summary', 'failed'] as const, swept: undefined },
		{ json: true, told: ['failed'] as const, swept: ['0001-repo-x', '0002-repo-y'] },
	])(
		'lot start beside a broken sibling repository, --json $json → what it closed told, one failure line',
		({ json, told, swept }) => {
			const { lot, reason, failure } = besideBroken()

			const said = starting({ lot, json, free: ENOUGH, extra: [] })

			const lines = {
				summary: oneLeft(reason),
				failed: expect.stringMatching(failure) as string,
			}
			expect({ exitCode: said.exitCode, about: said.about, swept: candidatesOf(said) }).toEqual({
				exitCode: 0,
				about: told.map((line) => lines[line]),
				swept,
			})
		},
	)

	it('lot close --json beside a broken sibling repository → summary and failure on standard error', () => {
		const { lot, reason, failure } = besideBroken()
		const other = addLandingLot({ lot, name: '0003-repo-z', branch: 'feat/z' })
		writeLandedFact({ lot: other, tip: other.tip })

		const said = closing({ named: lot, json: true })

		expect({ ...said, output: JSON.parse(said.output) as unknown }).toStrictEqual({
			exitCode: 0,
			output: closedArrayOf(lot),
			about: [oneLeft(reason), expect.stringMatching(failure)],
		})
		expect(existsSync(other.worktree)).toBe(false)
	})
})

describe('outside worktrees that cannot be counted', { timeout: STORE_CASE_TIMEOUT }, () => {
	/** A lot, and an open one of its store whose events cannot be read; the line of the count that failed. */
	function besideUnread(lot: LandingLot): string {
		const open = targetOf({ lot, later: [] })
		const events = join(open.lotFolder, STORE_FILES.events)
		writeFileSync(events, '')
		chmodSync(events, 0o000)
		const message = `EACCES: permission denied, open '${events}'`
		return fillMessage({ template: SWEEP_OUTSIDE_FAILED, values: { message } })
	}

	/** The verb's exit code and lines, or what it threw. */
	function saidOf(verb: () => Said): Omit<Said, 'output'> | { thrown: string } {
		try {
			const { exitCode, about } = verb()
			return { exitCode, about }
		} catch (error) {
			return { thrown: (error as Error).message }
		}
	}

	it.each([
		{ json: false, extra: [], told: ['swept', 'unread'] as const },
		{ json: true, extra: [], told: ['unread'] as const },
		{ json: true, extra: ['--dry-run'], told: ['unread'] as const },
	])(
		'lot start beside a lot with unreadable events, --json $json $extra → it goes on, one line',
		({ json, extra, told }) => {
			const lot = landedLotOf()
			const unread = besideUnread(lot)
			const values = { n: '1', c: '1', o: SWEEP_OUTSIDE_NOT_COUNTED }
			const lines = { unread, swept: fillMessage({ template: SWEEP_LINE_NONE_KEPT, values }) }

			expect(saidOf(() => starting({ lot, json, free: ENOUGH, extra }))).toEqual({
				exitCode: 0,
				about: told.map((line) => lines[line]),
			})
		},
	)

	it.each([{ json: false }, { json: true }])(
		'lot close beside a lot with unreadable events, --json $json → the named lot closed, one line',
		({ json }) => {
			const lot = landedLotOf()
			const line = besideUnread(lot)

			const said = saidOf(() => closing({ named: lot, json }))

			expect({ ...said, stands: existsSync(lot.worktree) }).toEqual({
				exitCode: 0,
				about: [line],
				stands: false,
			})
		},
	)
})

describe('what --json says beside the result', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([{ extra: [] }, { extra: ['--dry-run'] }])(
		'lot start --json $extra, disk unread → `diskUnread` holds the line, standard error none',
		({ extra }) => {
			const lot = landingLotOf()

			const unread = starting({ lot, json: true, free: undefined, extra })
			const line = fillMessage({
				template: START_DISK_UNKNOWN,
				values: { path: workspaceOf(lot) },
			})

			expect({
				exitCode: unread.exitCode,
				diskUnread: objectOf(unread).diskUnread,
				errors: linesWritten(spyStreams().stderr),
			}).toEqual({ exitCode: 0, diskUnread: line, errors: [] })
		},
	)

	it('lot close --json beside a hand-made worktree → the outside line on standard error, the bare array', () => {
		const lot = landedLotOf()
		git({
			root: lot.workspace.repository,
			args: ['worktree', 'add', '-q', '--detach', join(workspaceOf(lot), WORKTREES_FOLDER, 'hand')],
		})

		const said = closing({ named: lot, json: true })

		expect({ ...said, output: JSON.parse(said.output) as unknown }).toStrictEqual({
			exitCode: 0,
			output: closedArrayOf(lot),
			about: [fillMessage({ template: SWEEP_OUTSIDE_LINE, values: { k: '1' } })],
		})
	})

	it('lot close --json with a settled lot and a damaged one → the swept lines on standard error', () => {
		const { lot, left } = besideDamaged()
		const other = addLandingLot({ lot, name: '0003-repo-z', branch: 'feat/z' })
		writeLandedFact({ lot: other, tip: other.tip })

		const said = closing({ named: lot, json: true })

		expect({ ...said, output: JSON.parse(said.output) as unknown }).toStrictEqual({
			exitCode: 0,
			output: closedArrayOf(lot),
			about: [
				oneLeft(SWEEP_KIND_LABELS.unreadable),
				fillMessage({ template: SWEEP_LEFT_LINE, values: left }),
			],
		})
	})
})
