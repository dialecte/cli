/**
 * A landing pushes the head it judged (LND-1): the head is read once before the first hold, every write step checks the
 * branch is still on it, and the push sends exactly that commit. A commit made on the branch while the landing runs is
 * refused (never reset, never pushed unjudged); a commit made after the last check is not sent.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	landingRepository,
	landOnOrigin,
	parentChangeRequest,
	recordingHost,
	stackedRepository,
	storeLandingRepository,
} from '../../../test/land-lot.ts'
import { commitIn, headOf, mergeResolving } from '../../../test/landing-repository.ts'
import { git } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { hostSignatures } from '../rules/commit-messages.ts'
import { landLot } from './land-lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingRepository, StackedRepository } from '../../../test/land-lot.types.ts'
import type { ChangeRequest, HostAdapter } from '../host/host.types.ts'

/** What a landing's own steps do once when armed: commit on the lot's branch (a commit made during that step). */
const intrusion: { text?: () => void; forecast?: () => void; moved?: () => void } = {}

vi.mock('../change-request/change-request-sources.ts', async (importOriginal) => {
	const actual =
		await importOriginal<typeof import('../change-request/change-request-sources.ts')>()
	return {
		...actual,
		// the entry's template check names `templateRefs`; the text rendered after the move does not
		prepareChangeRequest: function prepared(
			params: Parameters<typeof actual.prepareChangeRequest>[0],
		) {
			if (params.templateRefs === undefined) {
				const fire = intrusion.text
				intrusion.text = undefined
				fire?.()
			}
			return actual.prepareChangeRequest(params)
		},
	}
})

vi.mock('../coordination/forecast.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../coordination/forecast.ts')>()
	return {
		...actual,
		forecastLot: function forecasted(params: Parameters<typeof actual.forecastLot>[0]) {
			const fire = intrusion.forecast
			intrusion.forecast = undefined
			fire?.()
			return actual.forecastLot(params)
		},
	}
})

vi.mock('../rules/commit-messages.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../rules/commit-messages.ts')>()
	return {
		...actual,
		// the moved-commit hold reads a `range`; the entry holds read from a `base`
		readLotCommits: function read(params: Parameters<typeof actual.readLotCommits>[0]) {
			if ('range' in params) {
				const fire = intrusion.moved
				intrusion.moved = undefined
				fire?.()
			}
			return actual.readLotCommits(params)
		},
	}
})

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
	intrusion.text = undefined
	intrusion.forecast = undefined
	intrusion.moved = undefined
})

const NOW = new Date('2026-12-22T09:00:00Z')
const INTRUDER = { 'src/intruder.ts': 'export const intruder = 1\n' }

/** `landLot` of the landing repository's lot `feat/x` into main. */
function land(params: { repository: LandingRepository; host: HostAdapter }) {
	return landLot({
		...params.repository,
		lot: '0001-repo-x',
		branch: 'feat/x',
		base: 'main',
		host: params.host,
		now: NOW,
	})
}

/** `landLot` of the stack's child `feat/y` into main. */
function landChild(params: { stack: StackedRepository; host: HostAdapter }) {
	return landLot({
		lot: '0002-repo-y',
		worktree: params.stack.child.worktree,
		branch: 'feat/y',
		base: 'main',
		lotFolder: params.stack.child.lotFolder,
		host: params.host,
		now: NOW,
	})
}

/** The commit origin's `branch` is at; empty when nothing was pushed. */
function originHead(params: { root: string; origin: string; branch: string }): string {
	return (
		git({ root: params.root, args: ['ls-remote', params.origin, `refs/heads/${params.branch}`] })
			.split('\t')[0]
			?.trim() ?? ''
	)
}

/** The head `landing.json` records in `lotFolder`; empty when none is recorded. */
function recordedHead(lotFolder: string): string {
	try {
		return (
			(JSON.parse(readFileSync(join(lotFolder, 'landing.json'), 'utf8')) as { head?: string })
				.head ?? ''
		)
	} catch {
		return ''
	}
}

/** `host` whose `method` first commits the intruder on the lot's worktree, once, then answers as `host` does. */
function committingDuring<Method extends keyof HostAdapter>(params: {
	host: HostAdapter
	method: Method
	worktree: string
}): HostAdapter {
	let done = false
	const original = params.host[params.method] as (call: unknown) => unknown
	return {
		...params.host,
		[params.method]: function intruded(call: unknown) {
			if (!done) {
				done = true
				commitIn({ root: params.worktree, files: INTRUDER, message: 'feat(x): intruder lands' })
			}
			return original(call)
		},
	}
}

/** A ready pull request #7 of the lot, not queued, no person's approval on record: the push dequeues it first. */
function readyChangeRequest(): ChangeRequest {
	return {
		number: 7,
		url: 'https://host.test/pull/7',
		title: 'feat(x): x answers one',
		body: '',
		state: 'open',
		draft: false,
		queued: false,
		head: '',
		base: 'main',
	}
}

/** The head-moved refusals' shared opening, and the phrase that tells the one before any move from the one after. */
const HEAD_MOVED_PREFIX = 'lot land: a commit landed on {branch} while the landing ran'
const BEFORE_ANY_MOVE = 'nothing moved, nothing pushed'
const AFTER_A_MOVE = 'so does any move this landing already made'

/** Whether a landing printed the head-moved refusal of the branch holding `phrase`. */
function refusedAsMoved(params: { lines: string[]; branch: string; phrase: string }): boolean {
	return params.lines.some(
		(line) =>
			line.startsWith(HEAD_MOVED_PREFIX.replace('{branch}', params.branch)) &&
			line.includes(params.phrase),
	)
}

describe('landLot: the head it judged', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('L-1 a commit made during the entry holds → refused before any write: nothing pushed, no landing recorded', () => {
		const repository = landingRepository()
		const { host } = recordingHost()
		const during = committingDuring({
			host,
			method: 'readChangeRequest',
			worktree: repository.worktree,
		})

		const landed = land({ repository, host: during })

		expect({
			exitCode: landed.exitCode,
			refusal: refusedAsMoved({ lines: landed.lines, branch: 'feat/x', phrase: BEFORE_ANY_MOVE }),
			pushed: originHead({ ...repository, branch: 'feat/x' }),
			recorded: recordedHead(repository.lotFolder),
			intruderKept: git({ root: repository.worktree, args: ['log', '-1', '--format=%s'] }).trim(),
		}).toEqual({
			exitCode: 1,
			refusal: true,
			pushed: '',
			recorded: '',
			intruderKept: 'feat(x): intruder lands',
		})
	})

	it('L-1b a commit made during the stack probe, the stack move a no-op → refused at the next checkpoint: nothing pushed, the commit stays', () => {
		const stack = stackedRepository()
		const { host } = recordingHost({ stacks: true, parent: parentChangeRequest() })
		const during = committingDuring({
			host,
			method: 'probeStacks',
			worktree: stack.child.worktree,
		})

		const landed = landChild({ stack, host: during })

		expect({
			exitCode: landed.exitCode,
			refusal: refusedAsMoved({ lines: landed.lines, branch: 'feat/y', phrase: AFTER_A_MOVE }),
			pushed: originHead({ root: stack.root, origin: stack.origin, branch: 'feat/y' }),
			intruderKept: git({
				root: stack.child.worktree,
				args: ['log', '-1', '--format=%s'],
			}).trim(),
		}).toEqual({ exitCode: 1, refusal: true, pushed: '', intruderKept: 'feat(x): intruder lands' })
	})

	it("L-1c a commit made during the forecast, origin ahead → refused before the rebase: nothing pushed, the commit stays the branch's tip", () => {
		const repository = landingRepository()
		landOnOrigin({ origin: repository.origin, files: { 'src/other.ts': 'export {}\n' } })
		intrusion.forecast = function commitIntruder() {
			commitIn({ root: repository.worktree, files: INTRUDER, message: 'feat(x): intruder lands' })
		}

		const landed = land({ repository, host: recordingHost().host })

		expect({
			exitCode: landed.exitCode,
			refusal: refusedAsMoved({ lines: landed.lines, branch: 'feat/x', phrase: AFTER_A_MOVE }),
			pushed: originHead({ ...repository, branch: 'feat/x' }),
			intruderKept: git({ root: repository.worktree, args: ['log', '-1', '--format=%s'] }).trim(),
		}).toEqual({ exitCode: 1, refusal: true, pushed: '', intruderKept: 'feat(x): intruder lands' })
	})

	it("L-2 a commit made after the move, during the text holds → refused: nothing pushed, the lane's commit stays on the branch (no reset)", () => {
		const repository = landingRepository()
		landOnOrigin({ origin: repository.origin, files: { 'src/other.ts': 'export {}\n' } })
		intrusion.text = function commitIntruder() {
			commitIn({ root: repository.worktree, files: INTRUDER, message: 'feat(x): intruder lands' })
		}

		const landed = land({ repository, host: recordingHost().host })

		expect({
			exitCode: landed.exitCode,
			refusal: refusedAsMoved({ lines: landed.lines, branch: 'feat/x', phrase: AFTER_A_MOVE }),
			pushed: originHead({ ...repository, branch: 'feat/x' }),
			intruderKept: git({ root: repository.worktree, args: ['log', '-1', '--format=%s'] }).trim(),
		}).toEqual({ exitCode: 1, refusal: true, pushed: '', intruderKept: 'feat(x): intruder lands' })
	})

	it('L-3 a commit made after the last check, while the host is asked about the queue → origin holds the judged head and landing.json records it', () => {
		const repository = landingRepository()
		const judged = headOf(repository.worktree)
		const { host } = recordingHost({ existing: readyChangeRequest() })
		const during = committingDuring({ host, method: 'readQueued', worktree: repository.worktree })

		land({ repository, host: during })

		expect({
			pushed: originHead({ ...repository, branch: 'feat/x' }),
			recorded: recordedHead(repository.lotFolder),
		}).toEqual({ pushed: judged, recorded: judged })
	})
})

describe(
	'landLot: the head it judged, landings that stay as they were',
	{
		timeout: SCRATCH_GIT_CASE_TIMEOUT,
	},
	() => {
		it('L-4 no commit during the landing → the judged head is the pushed head, recorded', () => {
			const repository = landingRepository()
			const head = headOf(repository.worktree)

			const landed = land({ repository, host: recordingHost().host })

			expect({
				exitCode: landed.exitCode,
				pushed: originHead({ ...repository, branch: 'feat/x' }),
				recorded: recordedHead(repository.lotFolder),
			}).toEqual({ exitCode: 0, pushed: head, recorded: head })
		})

		it('L-5 a merge-shaped lot, no commit during the landing → the merged head is the pushed head, recorded', () => {
			const repository = storeLandingRepository()
			landOnOrigin({ origin: repository.origin, files: { 'src/x.ts': 'export const x = 2\n' } })
			git({ root: repository.worktree, args: ['fetch', '-q', 'origin'] })
			mergeResolving({
				worktree: repository.worktree,
				topic: 'origin/main',
				files: { 'src/x.ts': 'export const x = 3\n' },
			})
			landOnOrigin({
				origin: repository.origin,
				files: { 'src/other.ts': 'export const other = 1\n' },
			})

			const landed = land({ repository, host: recordingHost().host })

			const head = headOf(repository.worktree)
			expect({
				exitCode: landed.exitCode,
				pushed: originHead({ ...repository, branch: 'feat/x' }),
				recorded: recordedHead(repository.lotFolder),
			}).toEqual({ exitCode: 0, pushed: head, recorded: head })
		})

		it('L-6 a lot on an open stack parent, no move → the pushed head is the entry head', () => {
			const stack = stackedRepository()
			const entry = headOf(stack.child.worktree)
			const { host } = recordingHost({ parent: parentChangeRequest() })

			const landed = landChild({ stack, host })

			expect({
				exitCode: landed.exitCode,
				pushed: originHead({ root: stack.root, origin: stack.origin, branch: 'feat/y' }),
				recorded: recordedHead(stack.child.lotFolder),
			}).toEqual({ exitCode: 0, pushed: entry, recorded: entry })
		})

		it('L-7 a stack landing whose parent merged (the lot moved off it) → the head after the move is the pushed head, recorded', () => {
			const stack = stackedRepository()
			const { host, setParent } = recordingHost({ parent: parentChangeRequest() })
			landChild({ stack, host })
			landOnOrigin({ origin: stack.origin, files: { 'src/x.ts': 'export const x = 1\n' } })
			setParent(parentChangeRequest({ state: 'merged' }))

			const landed = landChild({ stack, host })

			const head = headOf(stack.child.worktree)
			expect({
				exitCode: landed.exitCode,
				pushed: originHead({ root: stack.root, origin: stack.origin, branch: 'feat/y' }),
				recorded: recordedHead(stack.child.lotFolder),
			}).toEqual({ exitCode: 0, pushed: head, recorded: head })
		})

		it('L-8 a commit the landing moved refused by the identity hold → reset to the entry head, nothing pushed', () => {
			const repository = storeLandingRepository()
			const entry = headOf(repository.worktree)
			landOnOrigin({
				origin: repository.origin,
				files: { 'src/other.ts': 'export const other = 1\n' },
			})
			const signature = hostSignatures()[0] ?? 'no signature in the host table'
			vi.stubEnv('GIT_COMMITTER_NAME', signature.includes('@') ? 'Lot Helper' : signature)
			vi.stubEnv('GIT_COMMITTER_EMAIL', signature.includes('@') ? signature : 'helper@example.test')

			const landed = land({ repository, host: recordingHost().host })

			expect({
				exitCode: landed.exitCode,
				head: headOf(repository.worktree),
				pushed: originHead({ ...repository, branch: 'feat/x' }),
			}).toEqual({ exitCode: 1, head: entry, pushed: '' })
		})

		it("L-10 a commit made while the moved-commit hold runs, the hold then refusing → the lane's commit survives on the branch, nothing pushed, the refusal is the head-moved line", () => {
			const repository = storeLandingRepository()
			landOnOrigin({
				origin: repository.origin,
				files: { 'src/other.ts': 'export const other = 1\n' },
			})
			const signature = hostSignatures()[0] ?? 'no signature in the host table'
			vi.stubEnv('GIT_COMMITTER_NAME', signature.includes('@') ? 'Lot Helper' : signature)
			vi.stubEnv('GIT_COMMITTER_EMAIL', signature.includes('@') ? signature : 'helper@example.test')
			intrusion.moved = function commitIntruder() {
				commitIn({ root: repository.worktree, files: INTRUDER, message: 'feat(x): intruder lands' })
			}

			const landed = land({ repository, host: recordingHost().host })

			expect({
				exitCode: landed.exitCode,
				refusal: refusedAsMoved({
					lines: landed.lines,
					branch: 'feat/x',
					phrase: AFTER_A_MOVE,
				}),
				pushed: originHead({ ...repository, branch: 'feat/x' }),
				intruderKept: git({ root: repository.worktree, args: ['log', '-1', '--format=%s'] }).trim(),
			}).toEqual({
				exitCode: 1,
				refusal: true,
				pushed: '',
				intruderKept: 'feat(x): intruder lands',
			})
		})

		it("L-9 the first landing → the branch's upstream is origin's branch", () => {
			const repository = landingRepository()

			land({ repository, host: recordingHost().host })

			expect(
				git({
					root: repository.worktree,
					args: ['rev-parse', '--abbrev-ref', 'feat/x@{upstream}'],
				}).trim(),
			).toBe('origin/feat/x')
		})
	},
)
