/** `dialecte lot land <id>`: the store lot resolved, its worktree's branch landed through the host into the base. */
import { chmodSync, existsSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createBriefWorkspace, nameBaseBranch, writeStoreLot } from '../../test/brief-workspace.ts'
import { FIXTURE_TEMPLATE_PATH } from '../../test/change-request-template.constants.ts'
import { commitFirstLineFor } from '../../test/commit-first.ts'
import { recordingHost } from '../../test/land-lot.ts'
import { LANDING_NOW } from '../../test/landing-lot.constants.ts'
import {
	commitOwn,
	lotStateNameOf,
	registerLotEntry,
	startedLotOf,
} from '../../test/landing-lot.ts'
import {
	editOnOrigin,
	fastForwardTo,
	mergeCommitIn,
	ownCommitLinesFor,
	ownCommitLinesOf,
} from '../../test/landing-repository.ts'
import { cliTemplate } from '../../test/lot-describe.ts'
import { cloneRepository, git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { createRecordingSpawner } from '../../test/worktree-pool.ts'
import { SHORT_SHA_LENGTH } from '../lib/gate-records/gate-records.constants.ts'
import { registeredEntryOf } from '../lib/handover/handover-store-read.ts'
import { handoverStoreOf } from '../lib/handover/handover-store.ts'
import { NOTHING_BEYOND_BASE_LINE } from '../lib/handover/land-push.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import {
	LANDED_FILE,
	LANDED_SCHEMA,
	LANDED_STALE_FILE,
} from '../lib/landing/landed-record.constants.ts'
import { writeLanded } from '../lib/landing/landed-record.ts'
import { STACK_FILE } from '../lib/store/stack.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runLotClose } from './lot-close.ts'
import { LOT_LAND_LINES } from './lot-land.constants.ts'
import { runLotLand } from './lot-land.ts'
import { lotStop } from './lot-stop.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/**
 * A store lot `0001-repo-x` whose worktree holds one commit on `feat/x`, the repository pushed to a bare origin; its
 * identity names the base it was cut from as `baseRef` (`main` when left out) at main's commit.
 */
function landableLot(
	params: {
		baseRef?: (main: string) => string
		/** The branch the record names; a record without one when left out, as an older start wrote it. */
		branch?: string
		/** Whether local main holds a commit origin lacks when the lot is cut from it. */
		unpushed?: boolean
		/** The version main holds, the one the lot's commit sets, and the lot's commit message. */
		release?: { main: string; lot: string; message: string }
	} = {},
) {
	const workspace = createBriefWorkspace()
	const { release } = params
	writeFiles({
		root: workspace.repository,
		files: {
			[FIXTURE_TEMPLATE_PATH]: cliTemplate(),
			...(release && { 'package.json': `{ "version": "${release.main}" }\n` }),
		},
	})
	git({ root: workspace.repository, args: ['add', '-A'] })
	git({ root: workspace.repository, args: ['commit', '-qm', 'chore: the template'] })
	const origin = join(workspace.workspace, 'origin.git')
	git({ root: workspace.workspace, args: ['init', '-q', '--bare', '-b', 'main', origin] })
	git({ root: workspace.repository, args: ['remote', 'add', 'origin', origin] })
	git({ root: workspace.repository, args: ['push', '-q', '-u', 'origin', 'main'] })
	if (params.unpushed)
		git({
			root: workspace.repository,
			args: ['commit', '-q', '--allow-empty', '-m', 'chore: held locally'],
		})
	const worktree = join(workspace.workspace, '.worktrees', '0001-repo-x')
	git({
		root: workspace.repository,
		args: ['worktree', 'add', '-q', '-b', 'feat/x', worktree, 'main'],
	})
	const main = git({ root: workspace.repository, args: ['rev-parse', 'main'] }).trim()
	writeFiles({
		root: worktree,
		files: {
			'src/x.ts': 'export const x = 1\n',
			...(release && { 'package.json': `{ "version": "${release.lot}" }\n` }),
		},
	})
	git({ root: worktree, args: ['add', '-A'] })
	git({ root: worktree, args: ['commit', '-qm', 'feat(x): x answers one'] })
	const lotFolder = writeStoreLot({
		workspace,
		name: '0001-repo-x',
		scope: release ? ['src/', 'package.json'] : ['src/'],
		branch: 'feat/x',
		repository: workspace.repository,
		worktree,
		base: {
			ref: params.baseRef?.(main) ?? 'main',
			commit: main,
			...(params.branch !== undefined && { branch: params.branch }),
		},
		...(release && {
			brief: { lots: [{ paths: ['src/', 'package.json'], message: release.message }] },
		}),
	})
	return { workspace, lotFolder, worktree, main }
}

/** What origin's main commits when it moves on, inside the default brief's scope. */
const MAIN_IN_SCOPE = { 'src/dataflow/main.ts': 'export const main = 1\n' }

/** The lot's own work, inside the default brief's scope. */
const OWN_FILE = 'src/dataflow/own.ts'

/** The 0454 sequence: a lot started (recorded, no commit), origin's main moved on, the branch fast-forwarded to it: main's commit. */
function broughtMainOf(lot: LandingLot): string {
	const main = editOnOrigin({ repository: lot.repository, files: MAIN_IN_SCOPE })
	fastForwardTo({ worktree: lot.worktree, ref: 'origin/main' })
	return main
}

/** The commit origin's copy of the lot's branch names; empty when origin has none. */
function originBranchOf(lot: LandingLot): string {
	return git({
		root: lot.workspace.repository,
		args: ['ls-remote', lot.repository.origin, `refs/heads/${lot.branch}`],
	})
		.split('\t')[0]
		.trim()
}

/** The text of `name` in the lot's folder read as JSON; undefined when absent. */
function lotRecordOf(params: { lot: LandingLot; name: string }): unknown {
	const path = join(params.lot.lotFolder, params.name)
	return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as unknown) : undefined
}

/** `lot land <lot>` from the main checkout through a recording host: the result and the host's calls. */
function landStarted(lot: LandingLot) {
	const { host, calls } = recordingHost()
	return { result: runLotLand({ cwd: lot.workspace.repository, argv: [lot.name], host }), calls }
}

/** A fact by ancestry naming `tip`, as the cli before the record wrote it. */
function writeAncestorFact(params: { lot: LandingLot; tip: string }): void {
	writeLanded({
		lotFolder: params.lot.lotFolder,
		fact: {
			schema: LANDED_SCHEMA,
			how: 'ancestor',
			tip: params.tip,
			base: 'main',
			at: LANDING_NOW.toISOString(),
		},
	})
}

describe('dialecte lot land: a recorded lot', { timeout: STORE_CASE_TIMEOUT }, () => {
	it("R1: the 0454 sequence (started, origin's main moved, the branch fast-forwarded to it, no commit) → refused, nothing beyond the base naming main's commit; no landed.json; still working", () => {
		const lot = startedLotOf()
		const main = broughtMainOf(lot)

		const { result } = landStarted(lot)

		expect({
			exitCode: result.exitCode,
			output: result.output,
			landed: existsSync(join(lot.lotFolder, LANDED_FILE)),
			state: lotStateNameOf(lot),
			record: ownCommitLinesOf({ lotFolder: lot.lotFolder }),
		}).toEqual({
			record: [],
			exitCode: 1,
			output: expect.stringContaining(
				fillMessage({
					template: NOTHING_BEYOND_BASE_LINE,
					values: { branch: lot.branch, base: 'main', head: main.slice(0, SHORT_SHA_LENGTH) },
				}),
			),
			landed: false,
			state: 'working',
		})
	})

	it('R1b: the 0454 sequence, then a commit X of its own → X pushed, its change request opened', () => {
		const lot = startedLotOf()
		broughtMainOf(lot)
		landStarted(lot)
		const own = commitOwn({ lot, file: OWN_FILE })

		const { result, calls } = landStarted(lot)

		expect({
			exitCode: result.exitCode,
			opened: calls.filter((call) => call.startsWith(`open ${lot.branch} -> main `)).length,
			pushed: originBranchOf(lot),
			record: ownCommitLinesOf({ lotFolder: lot.lotFolder }),
		}).toEqual({ exitCode: 0, opened: 1, pushed: own, record: ownCommitLinesFor([own]) })
	})

	it('R2: the 0454 branch holding a landed.json naming main s commit as the old cli wrote it, then a commit X → X lands; the fact moved aside to landed.stale.json', () => {
		const lot = startedLotOf()
		const main = broughtMainOf(lot)
		writeAncestorFact({ lot, tip: main })
		const own = commitOwn({ lot, file: OWN_FILE })

		const { result } = landStarted(lot)

		expect({
			exitCode: result.exitCode,
			pushed: originBranchOf(lot),
			aside: lotRecordOf({ lot, name: LANDED_STALE_FILE }),
			landed: existsSync(join(lot.lotFolder, LANDED_FILE)),
		}).toEqual({
			exitCode: 0,
			pushed: own,
			aside: expect.objectContaining({ how: 'ancestor', tip: main }),
			landed: false,
		})
	})

	it('R2d: the same stale fact and a file left uncommitted → refused with the commit-first line, exit 1, the fact not moved aside', () => {
		const lot = startedLotOf()
		const main = broughtMainOf(lot)
		writeAncestorFact({ lot, tip: main })
		commitOwn({ lot, file: OWN_FILE })
		writeFiles({ root: lot.worktree, files: { 'src/dataflow/left.ts': 'export {}\n' } })

		const { result } = landStarted(lot)

		expect({
			exitCode: result.exitCode,
			output: result.output,
			stale: lotRecordOf({ lot, name: LANDED_STALE_FILE }),
			landed: existsSync(join(lot.lotFolder, LANDED_FILE)),
		}).toEqual({
			exitCode: 1,
			output: expect.stringContaining(
				commitFirstLineFor({ verb: 'land', lot: lot.name, paths: ['src/dataflow/left.ts'] }),
			),
			stale: undefined,
			landed: true,
		})
	})

	it('R3: the same with its registry entry committed → refused as committed, the refusal unchanged, the fact left in place', () => {
		const lot = startedLotOf()
		const main = broughtMainOf(lot)
		writeAncestorFact({ lot, tip: main })
		commitOwn({ lot, file: OWN_FILE })
		registerLotEntry({ lot, state: 'committed' })

		const { result, calls } = landStarted(lot)

		expect({
			result,
			calls,
			landed: existsSync(join(lot.lotFolder, LANDED_FILE)),
			aside: existsSync(join(lot.lotFolder, LANDED_STALE_FILE)),
		}).toEqual({
			result: {
				exitCode: 1,
				output: LOT_LAND_LINES.notLandable
					.replace('{lot}', lot.name)
					.replace('{state}', 'committed'),
			},
			calls: [],
			landed: true,
			aside: false,
		})
	})

	it("R4: an empty lot that merged origin's moved main --no-ff (a clean merge G) → no landed.json, no committed refusal: G pushed", () => {
		const lot = startedLotOf()
		editOnOrigin({ repository: lot.repository, files: MAIN_IN_SCOPE })
		const merge = mergeCommitIn({ root: lot.worktree, topic: 'origin/main' })
		const record = ownCommitLinesOf({ lotFolder: lot.lotFolder })

		const { result } = landStarted(lot)

		expect({
			record,
			exitCode: result.exitCode,
			landed: existsSync(join(lot.lotFolder, LANDED_FILE)),
			pushed: originBranchOf(lot),
		}).toEqual({ record: ownCommitLinesFor([merge]), exitCode: 0, landed: false, pushed: merge })
	})
})

describe('dialecte lot land', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a store lot → its branch landed into main through the host, the landing recorded in its folder, exit 0', () => {
		const { workspace, lotFolder } = landableLot()
		const { host, calls } = recordingHost()

		const result = runLotLand({ cwd: workspace.repository, argv: ['0001-repo-x'], host })

		expect(result.exitCode).toBe(0)
		expect(calls).toEqual(['read feat/x', 'open feat/x -> main "feat: x" draft'])
		expect(JSON.parse(readFileSync(join(lotFolder, 'landing.json'), 'utf8'))).toMatchObject({
			number: 7,
		})
		expect(result.output).toContain('dialecte lot approve 0001-repo-x --by <who> queues it')
	})

	it('a lot setting 0.9.0 whose title names 0.8.4 → refused naming lot brief, nothing pushed, no pull request opened', () => {
		const { workspace } = landableLot({
			release: { main: '0.8.4', lot: '0.9.0', message: 'chore(release): @scope/x 0.8.4' },
		})
		const { host, calls } = recordingHost()

		const result = runLotLand({ cwd: workspace.repository, argv: ['0001-repo-x'], host })

		expect({
			exitCode: result.exitCode,
			output: result.output,
			opened: calls.filter((call) => call.startsWith('open ')),
			pushed: git({
				root: workspace.repository,
				args: ['ls-remote', '--heads', 'origin', 'feat/x'],
			}).trim(),
		}).toEqual({
			exitCode: 1,
			output: expect.stringContaining(
				'lot land: the title "chore(release): @scope/x 0.8.4" does not name 0.9.0, the version this lot sets: correct lots[0].message with dialecte lot brief 0001-repo-x',
			),
			opened: [],
			pushed: '',
		})
	})

	it('--draft → refused, exit 2, nothing asked of the host or pushed: lot land always drafts now, lot approve queues', () => {
		const { workspace } = landableLot()
		const { host, calls } = recordingHost()

		const result = runLotLand({ cwd: workspace.repository, argv: ['0001-repo-x', '--draft'], host })

		expect({ result, calls }).toEqual({
			result: {
				exitCode: 2,
				output: 'lot land: --draft is gone: lot land always drafts now; queue with lot approve',
			},
			calls: [],
		})
	})

	it('a base named by its commit, which main holds → not a stack: landed into main', () => {
		const { workspace } = landableLot({ baseRef: (main) => main.slice(0, 7), branch: 'main' })
		const { host, calls } = recordingHost()

		const result = runLotLand({ cwd: workspace.repository, argv: ['0001-repo-x'], host })

		expect(result.exitCode).toBe(0)
		expect(calls).toContain('open feat/x -> main "feat: x" draft')
	})

	it('cut from a commit main does not hold, named by its sha → a stack: refused naming the commit, nothing asked of the host', () => {
		const { workspace } = landableLot()
		const parent = join(workspace.workspace, '.worktrees', 'parent')
		git({
			root: workspace.repository,
			args: ['worktree', 'add', '-q', '-b', 'feat/parent', parent, 'main'],
		})
		writeFiles({ root: parent, files: { 'src/p.ts': 'export const p = 1\n' } })
		git({ root: parent, args: ['add', 'src/p.ts'] })
		git({ root: parent, args: ['commit', '-qm', 'feat(p): p answers one'] })
		const cut = git({ root: parent, args: ['rev-parse', 'HEAD'] }).trim()
		const child = join(workspace.workspace, '.worktrees', '0002-repo-y')
		git({ root: workspace.repository, args: ['worktree', 'add', '-q', '-b', 'feat/y', child, cut] })
		writeStoreLot({
			workspace,
			name: '0002-repo-y',
			scope: ['src/y/'],
			branch: 'feat/y',
			repository: workspace.repository,
			worktree: child,
			base: { ref: cut.slice(0, 7), commit: cut, branch: 'main' },
		})
		const { host, calls } = recordingHost()

		const result = runLotLand({ cwd: workspace.repository, argv: ['0002-repo-y'], host })

		expect(result.exitCode).toBe(1)
		expect(result.output).toContain(
			`was cut from ${cut.slice(0, 7)} (${cut.slice(0, 12)}), which main does not hold`,
		)
		expect(calls).toEqual([])
	})

	it.each([
		{ label: 'no id', argv: [] },
		{ label: 'two ids', argv: ['0001-repo-x', '0002-repo-y'] },
	])('$label → usage, exit 2, nothing landed', ({ argv }) => {
		const { workspace, lotFolder } = landableLot()
		const { host, calls } = recordingHost()

		expect(runLotLand({ cwd: workspace.repository, argv, host }).exitCode).toBe(2)
		expect(calls).toEqual([])
		expect(existsSync(join(lotFolder, 'landing.json'))).toBe(false)
	})
})

type LandableLot = ReturnType<typeof landableLot>

/** A landable lot recorded on `trunk`, which origin holds at main's commit. */
function lotOnTrunk(): LandableLot {
	const lot = landableLot({ branch: 'trunk' })
	git({ root: lot.workspace.repository, args: ['push', '-q', 'origin', 'main:trunk'] })
	return lot
}

/** `lot land 0001-repo-x` refused: its result, the host's calls and what origin holds of the lot's branch. */
function refusedLandingOf({ workspace }: LandableLot) {
	const { host, calls } = recordingHost()
	const result = runLotLand({ cwd: workspace.repository, argv: ['0001-repo-x'], host })
	const pushed = git({
		root: workspace.repository,
		args: ['for-each-ref', '--format=%(refname)', 'refs/remotes/origin/feat/x'],
	}).trim()
	return { result, calls, pushed }
}

describe('dialecte lot land: the branch of the record', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([
		{
			name: 'a record on trunk, the main checkout naming no base branch → opened into trunk',
			arrange: function onTrunk() {
				return lotOnTrunk()
			},
			into: 'trunk',
		},
		{
			name: 'a record on trunk, the main checkout naming another branch → opened into trunk',
			arrange: function onTrunkCheckoutElsewhere() {
				const lot = lotOnTrunk()
				nameBaseBranch({ root: lot.workspace.repository, branch: 'elsewhere' })
				return lot
			},
			into: 'trunk',
		},
		{
			name: 'a record on main, the main checkout naming another branch → opened into main',
			arrange: function onMainCheckoutElsewhere() {
				const lot = landableLot({ branch: 'main' })
				nameBaseBranch({ root: lot.workspace.repository, branch: 'elsewhere' })
				return lot
			},
			into: 'main',
		},
	])('$name', ({ arrange, into }) => {
		const { workspace } = arrange()
		const { host, calls } = recordingHost()

		const result = runLotLand({ cwd: workspace.repository, argv: ['0001-repo-x'], host })

		expect({ exitCode: result.exitCode, calls }).toStrictEqual({
			exitCode: 0,
			calls: ['read feat/x', `open feat/x -> ${into} "feat: x" draft`],
		})
	})

	it.each<{
		name: string
		arrange: () => LandableLot
		exitCode: number
		output: (lot: LandableLot) => string
	}>([
		{
			name: 'an older record at a short commit → unread, the way out named, the host not asked',
			arrange: () => landableLot({ baseRef: (main) => main.slice(0, 7) }),
			exitCode: 1,
			output: ({ main }) =>
				`lot land: lot base unread: the record of 0001-repo-x names no branch to land on (it was started at ${main.slice(0, 7)}): stop it (dialecte lot stop 0001-repo-x --reason "<why>"), start it again with a brief that names a new branch (dialecte lot start <brief.json> --from 0001-repo-x), and bring its commits over by hand, nothing pushed`,
		},
		{
			name: 'an older record beside a damaged stack record → unread, to repair by hand, the host not asked',
			arrange: function damagedStack() {
				const lot = landableLot()
				writeFileSync(join(lot.lotFolder, STACK_FILE), '{')
				return lot
			},
			exitCode: 1,
			output: () =>
				'lot land: lot base unread: the records of 0001-repo-x do not read (stack.json does not read as a stack record): repair them by hand, nothing pushed',
		},
		{
			name: 'a cut local main holds and origin does not → main to push first, the host not asked',
			arrange: () => landableLot({ branch: 'main', unpushed: true }),
			exitCode: 1,
			output: ({ main }) =>
				`lot land: 0001-repo-x was cut from ${main.slice(0, 12)}, which the local main holds and origin/main does not: push main first, or start the lot again from origin/main, nothing pushed`,
		},
		{
			name: 'a recorded branch origin does not hold → that origin holds no such branch, the host not asked',
			arrange: () => landableLot({ branch: 'gone' }),
			exitCode: 1,
			output: () => 'lot land: origin holds no branch gone to land on: nothing pushed',
		},
		{
			name: 'a repository with no origin → that origin holds no branch, the host not asked',
			arrange: function noOrigin() {
				const lot = landableLot({ branch: 'main' })
				git({ root: lot.workspace.repository, args: ['remote', 'remove', 'origin'] })
				return lot
			},
			exitCode: 1,
			output: () => 'lot land: origin holds no branch main to land on: nothing pushed',
		},
		{
			name: 'a lot folder whose identity is gone → damaged, the host not asked',
			arrange: function noIdentity() {
				const lot = landableLot()
				rmSync(join(lot.lotFolder, STORE_FILES.identity))
				return lot
			},
			exitCode: 1,
			output: () => 'lot land: 0001-repo-x is damaged: dialecte lot status 0001-repo-x says how',
		},
	])('$name', ({ arrange, exitCode, output }) => {
		const lot = arrange()

		const refused = refusedLandingOf(lot)

		expect(refused).toStrictEqual({
			result: { exitCode, output: output(lot) },
			calls: [],
			pushed: '',
		})
	})

	it('a lot recorded without a worktree → no worktree to land, the host not asked', () => {
		const workspace = createBriefWorkspace()
		writeStoreLot({
			workspace,
			name: '0001-repo-x',
			scope: ['src/'],
			repository: workspace.repository,
			simulated: true,
		})
		const { host, calls } = recordingHost()

		const result = runLotLand({ cwd: workspace.repository, argv: ['0001-repo-x'], host })

		expect({ result, calls }).toStrictEqual({
			result: {
				exitCode: 2,
				output:
					'lot land: 0001-repo-x has no worktree to land (a simulated lot, or its identity unreadable)',
			},
			calls: [],
		})
	})
})

/** The lot's pushed head squash-merged into origin's main from another clone, as the merge queue lands it. */
function squashOnOrigin(params: { workspace: { workspace: string }; head: string }): void {
	const other = join(temporaryFolder('dialecte-land-queue-'), 'queue')
	cloneRepository({ origin: join(params.workspace.workspace, 'origin.git'), into: other })
	git({ root: other, args: ['fetch', '-q', 'origin', params.head] })
	git({ root: other, args: ['merge', '-q', '--squash', 'FETCH_HEAD'] })
	git({ root: other, args: ['commit', '-qm', 'feat(x): x (squashed)'] })
	git({ root: other, args: ['push', '-q', 'origin', 'main'] })
}

describe('dialecte lot close of a landed lot', { timeout: STORE_CASE_TIMEOUT }, () => {
	it("its landing's change request merged at the pushed head → the close says the lot is committed first", () => {
		const { workspace, lotFolder } = landableLot()
		runLotLand({ cwd: workspace.repository, argv: ['0001-repo-x'], host: recordingHost().host })
		const landing = JSON.parse(readFileSync(join(lotFolder, 'landing.json'), 'utf8')) as {
			head: string
		}
		const merged = recordingHost({
			existing: {
				number: 7,
				url: 'https://host.test/pull/7',
				title: 'feat: x',
				body: '',
				state: 'merged',
				draft: false,
				queued: false,
				head: landing.head,
			},
		})
		const name =
			registeredEntryOf({ store: handoverStoreOf(workspace.repository), folder: lotFolder })
				?.name ?? ''

		const closed = runLotClose({
			cwd: workspace.repository,
			argv: [name],
			host: merged.host,
			spawner: createRecordingSpawner().spawner,
		})

		expect(closed.output).toContain('change request #7 merged')
		expect(
			registeredEntryOf({ store: handoverStoreOf(workspace.repository), folder: lotFolder })?.state,
		).toBe('committed')
	})

	it("its landing's change request merged, on a GitHub origin → the close names the pull request", () => {
		const { workspace, lotFolder } = landableLot()
		runLotLand({ cwd: workspace.repository, argv: ['0001-repo-x'], host: recordingHost().host })
		git({
			root: workspace.repository,
			args: ['config', 'remote.origin.url', 'https://github.com/o/r.git'],
		})
		const landing = JSON.parse(readFileSync(join(lotFolder, 'landing.json'), 'utf8')) as {
			head: string
		}
		const merged = recordingHost({
			existing: {
				number: 7,
				url: 'https://host.test/pull/7',
				title: 'feat: x',
				body: '',
				state: 'merged',
				draft: false,
				queued: false,
				head: landing.head,
			},
		})
		const name =
			registeredEntryOf({ store: handoverStoreOf(workspace.repository), folder: lotFolder })
				?.name ?? ''

		const closed = runLotClose({
			cwd: workspace.repository,
			argv: [name],
			host: merged.host,
			spawner: createRecordingSpawner().spawner,
		})

		expect(closed.output).toContain('pull request #7 merged')
	})
})

describe(
	'dialecte lot close after a push outside lot land',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		/**
		 * The lot landed as a draft, then a fix committed and pushed by hand (the recorded head is the draft's), then closed
		 * with its pull request merged at `mergedAt` (given the worktree's HEAD).
		 */
		function closeAfterHandPush(params: { mergedAt: (head: string) => string }) {
			const { workspace, lotFolder } = landableLot()
			const worktree = join(workspace.workspace, '.worktrees', '0001-repo-x')
			runLotLand({
				cwd: workspace.repository,
				argv: ['0001-repo-x'],
				host: recordingHost().host,
			})
			writeFiles({ root: worktree, files: { 'src/x.ts': 'export const x = 2\n' } })
			git({ root: worktree, args: ['commit', '-qam', 'fix(x): x answers two'] })
			git({ root: worktree, args: ['push', '-q', 'origin', 'feat/x'] })
			const head = git({ root: worktree, args: ['rev-parse', 'HEAD'] }).trim()
			const merged = recordingHost({
				existing: {
					number: 7,
					url: 'https://host.test/pull/7',
					title: 'feat: x',
					body: '',
					state: 'merged',
					draft: false,
					queued: false,
					head: params.mergedAt(head),
				},
			})
			const store = handoverStoreOf(workspace.repository)
			const name = registeredEntryOf({ store, folder: lotFolder })?.name ?? ''
			const closed = runLotClose({
				cwd: workspace.repository,
				argv: [name],
				host: merged.host,
				spawner: createRecordingSpawner().spawner,
			})
			return {
				closed,
				head,
				landed: JSON.parse(readFileSync(join(lotFolder, 'landed.json'), 'utf8')) as unknown,
				state: registeredEntryOf({ store, folder: lotFolder })?.state,
			}
		}

		it("merged at the worktree's HEAD, landing.json naming the draft's head → committed, its landed fact at the merged head", () => {
			const { closed, head, landed, state } = closeAfterHandPush({
				mergedAt: (worktreeHead) => worktreeHead,
			})

			expect({
				line: closed.output.includes(
					`landed on main at ${head.slice(0, 12)}: change request #7 merged`,
				),
				state,
				landed,
			}).toMatchObject({ line: true, state: 'committed', landed: { how: 'host', tip: head } })
		})
	},
)

describe(
	'dialecte lot close of a lot rebuilt before its landing',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		/**
		 * The lot's commit dropped, a work-in-progress commit writing `wip` made then dropped (a reset to rebuild the lot),
		 * the lot committed again, landed, and closed with its pull request merged at the landed head.
		 */
		function closeRebuiltLot(params: {
			wip: Record<string, string>
			afterLanding?: (worktree: string) => void
		}) {
			const { workspace, lotFolder } = landableLot()
			const worktree = join(workspace.workspace, '.worktrees', '0001-repo-x')
			git({ root: worktree, args: ['reset', '-q', '--hard', 'HEAD~1'] })
			writeFiles({ root: worktree, files: params.wip })
			git({ root: worktree, args: ['add', '-A'] })
			git({ root: worktree, args: ['commit', '-qm', 'wip: before the rebuild'] })
			git({ root: worktree, args: ['reset', '-q', '--hard', 'HEAD~1'] })
			writeFiles({ root: worktree, files: { 'src/x.ts': 'export const x = 1\n' } })
			git({ root: worktree, args: ['add', 'src/x.ts'] })
			git({ root: worktree, args: ['commit', '-qm', 'feat(x): x answers one, rebuilt'] })
			runLotLand({ cwd: workspace.repository, argv: ['0001-repo-x'], host: recordingHost().host })
			params.afterLanding?.(worktree)
			const landing = JSON.parse(readFileSync(join(lotFolder, 'landing.json'), 'utf8')) as {
				head: string
			}
			squashOnOrigin({ workspace, head: landing.head })
			const merged = recordingHost({
				existing: {
					number: 7,
					url: 'https://host.test/pull/7',
					title: 'feat: x',
					body: '',
					state: 'merged',
					draft: false,
					queued: false,
					head: landing.head,
				},
			})
			const name =
				registeredEntryOf({ store: handoverStoreOf(workspace.repository), folder: lotFolder })
					?.name ?? ''
			const closed = runLotClose({
				cwd: workspace.repository,
				argv: [name],
				host: merged.host,
				spawner: createRecordingSpawner().spawner,
				listProcesses: function none() {
					return []
				},
			})
			return { closed, worktree }
		}

		it('a work-in-progress commit on lot paths made after the landing and dropped, then one more commit → still kept, named', () => {
			const { closed, worktree } = closeRebuiltLot({
				wip: { 'src/x.ts': 'export const x = 0\n' },
				afterLanding: function dropThenCommit(root) {
					writeFiles({ root, files: { 'src/x.ts': 'export const x = 3\n' } })
					git({ root, args: ['commit', '-qam', 'wip: after the landing'] })
					git({ root, args: ['reset', '-q', '--hard', 'HEAD~1'] })
					writeFiles({ root, files: { 'src/y.ts': 'export const y = 1\n' } })
					git({ root, args: ['add', 'src/y.ts'] })
					git({ root, args: ['commit', '-qm', 'feat(y): y answers one'] })
				},
			})

			expect({
				named: closed.output.includes('1 commit(s) made since its landing'),
				worktree: existsSync(worktree),
			}).toEqual({ named: true, worktree: true })
		})

		it('a dropped work-in-progress commit touching a file outside the lot paths → closed: its branch reflog holds it, named with the reflog clock', () => {
			const { closed, worktree } = closeRebuiltLot({ wip: { 'README.md': 'wip\n' } })

			expect({
				named: closed.output.includes(
					"dropped from the branch, kept in its reflog until git's reflog expiry",
				),
				worktree: existsSync(worktree),
			}).toEqual({ named: true, worktree: false })
		})
	},
)

describe('dialecte lot close named by its lot id', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('the lot folder name of a landed lot whose hand-over entry has another name → that entry confirmed and closed', () => {
		const { workspace, lotFolder } = landableLot()
		runLotLand({ cwd: workspace.repository, argv: ['0001-repo-x'], host: recordingHost().host })
		const landing = JSON.parse(readFileSync(join(lotFolder, 'landing.json'), 'utf8')) as {
			head: string
		}
		const merged = recordingHost({
			existing: {
				number: 7,
				url: 'https://host.test/pull/7',
				title: 'feat: x',
				body: '',
				state: 'merged',
				draft: false,
				queued: false,
				head: landing.head,
			},
		})

		const closed = runLotClose({
			cwd: workspace.repository,
			argv: ['0001-repo-x'],
			host: merged.host,
			spawner: createRecordingSpawner().spawner,
			listProcesses: function none() {
				return []
			},
		})

		expect({
			confirmed: closed.output.includes('change request #7 merged'),
			exitCode: closed.exitCode,
			state: registeredEntryOf({ store: handoverStoreOf(workspace.repository), folder: lotFolder })
				?.state,
		}).toEqual({ confirmed: true, exitCode: 0, state: 'committed' })
	})
})

describe('dialecte lot close of a lot its landing rebased', { timeout: STORE_CASE_TIMEOUT }, () => {
	/** The lot landed after origin's main moved (rebased), then closed with its pull request merged at the pushed head. */
	function landRebasedThenClose(
		params: { afterLanding?: (landed: { worktree: string; lotFolder: string }) => void } = {},
	) {
		const { workspace, lotFolder } = landableLot()
		const worktree = join(workspace.workspace, '.worktrees', '0001-repo-x')
		const other = join(workspace.workspace, 'other')
		// the scratch identity: a CI machine has no git identity of its own
		cloneRepository({ origin: join(workspace.workspace, 'origin.git'), into: other })
		writeFiles({ root: other, files: { 'src/other.ts': 'export {}\n' } })
		git({ root: other, args: ['add', 'src/other.ts'] })
		git({ root: other, args: ['commit', '-qm', 'feat: landed by the queue'] })
		git({ root: other, args: ['push', '-q', 'origin', 'main'] })
		runLotLand({ cwd: workspace.repository, argv: ['0001-repo-x'], host: recordingHost().host })
		params.afterLanding?.({ worktree, lotFolder })
		const landing = JSON.parse(readFileSync(join(lotFolder, 'landing.json'), 'utf8')) as {
			head: string
		}
		squashOnOrigin({ workspace, head: landing.head })
		const merged = recordingHost({
			existing: {
				number: 7,
				url: 'https://host.test/pull/7',
				title: 'feat: x',
				body: '',
				state: 'merged',
				draft: false,
				queued: false,
				head: landing.head,
			},
		})
		const name =
			registeredEntryOf({ store: handoverStoreOf(workspace.repository), folder: lotFolder })
				?.name ?? ''
		const closed = runLotClose({
			cwd: workspace.repository,
			argv: [name, '--json'],
			host: merged.host,
			spawner: createRecordingSpawner().spawner,
			listProcesses: function none() {
				return []
			},
		})
		return { closed, worktree }
	}

	it('its pre-rebase commits only in the HEAD reflog, their work squash-merged → the worktree closes', () => {
		const { closed, worktree } = landRebasedThenClose()

		expect(closed.output).not.toContain('its removal would lose')
		expect(existsSync(worktree)).toBe(false)
	})

	it('a reflog commit with work of its own made after the landing, then dropped → closed: its branch reflog holds it, named with the reflog clock', () => {
		const { closed, worktree } = landRebasedThenClose({
			afterLanding: function dropOne(landed) {
				writeFiles({ root: landed.worktree, files: { 'src/dropped.ts': 'export {}\n' } })
				git({ root: landed.worktree, args: ['add', 'src/dropped.ts'] })
				git({ root: landed.worktree, args: ['commit', '-qm', 'wip: dropped'] })
				git({ root: landed.worktree, args: ['reset', '-q', '--hard', 'HEAD~1'] })
			},
		})

		expect(closed.output).toContain(
			"dropped from the branch, kept in its reflog until git's reflog expiry",
		)
		expect(existsSync(worktree)).toBe(false)
	})

	/** After the landing: a commit beside the lot's own (same parent) adding `src/x.ts` as `text`, then dropped. */
	function dropSibling(text: string) {
		return function dropOne(landed: { worktree: string; lotFolder: string }) {
			const root = landed.worktree
			const tip = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
			git({ root, args: ['reset', '-q', '--hard', 'HEAD~1'] })
			writeFiles({ root, files: { 'src/x.ts': text } })
			git({ root, args: ['add', 'src/x.ts'] })
			git({ root, args: ['commit', '-qm', 'wip: a sibling'] })
			git({ root, args: ['reset', '-q', '--hard', tip] })
		}
	}

	it('a dropped commit the same as the lot one but for its indentation -> closed, never counted landed: named as held by the branch reflog only', () => {
		const { closed, worktree } = landRebasedThenClose({
			afterLanding: dropSibling('  export const x = 1\n'),
		})

		expect(closed.output).toContain(
			"dropped from the branch, kept in its reflog until git's reflog expiry",
		)
		expect(existsSync(worktree)).toBe(false)
	})

	it('a dropped commit with another patch -> closed, named as held by the branch reflog only', () => {
		const { closed, worktree } = landRebasedThenClose({
			afterLanding: dropSibling('export const x = 2\n'),
		})

		expect(closed.output).toContain(
			"dropped from the branch, kept in its reflog until git's reflog expiry",
		)
		expect(existsSync(worktree)).toBe(false)
	})
})

describe(
	'dialecte lot close of a landed lot holding its own declaration',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		/**
		 * The lot landed (no rebase) with `.dialecte/lot.json` and `extra` ignored files in its worktree, then closed
		 * merged. `link`: where its `.dialecte/lot` points (`own`, the default: this lot's folder; `other`: another lot's
		 * folder); `archived`: a `lot.json` already archived in the lot folder; `readOnly`: the lot folder read-only during
		 * the close (the archive copy cannot be written).
		 */
		function landWithDeclarationThenClose(
			params: {
				extra?: Record<string, string>
				link?: 'own' | 'other'
				archived?: string
				readOnly?: boolean
			} = {},
		) {
			const { workspace, lotFolder } = landableLot()
			const worktree = join(workspace.workspace, '.worktrees', '0001-repo-x')
			writeFiles({
				root: workspace.repository,
				files: { '.git/info/exclude': '.dialecte/\n*.tmp\n' },
			})
			writeFiles({
				root: worktree,
				files: {
					'.dialecte/lot.json': '{"accept":[{"case":"a","reason":"b"}]}\n',
					...params.extra,
				},
			})
			symlinkSync(
				params.link === 'other' ? temporaryFolder('dialecte-other-lot-') : lotFolder,
				join(worktree, '.dialecte', 'lot'),
			)
			runLotLand({ cwd: workspace.repository, argv: ['0001-repo-x'], host: recordingHost().host })
			if (params.archived !== undefined) writeFileSync(join(lotFolder, 'lot.json'), params.archived)
			const landing = JSON.parse(readFileSync(join(lotFolder, 'landing.json'), 'utf8')) as {
				head: string
			}
			const merged = recordingHost({
				existing: {
					number: 7,
					url: 'https://host.test/pull/7',
					title: 'feat: x',
					body: '',
					state: 'merged',
					draft: false,
					queued: false,
					head: landing.head,
				},
			})
			const name =
				registeredEntryOf({ store: handoverStoreOf(workspace.repository), folder: lotFolder })
					?.name ?? ''
			if (params.readOnly) chmodSync(lotFolder, 0o555)
			try {
				const closed = runLotClose({
					cwd: workspace.repository,
					argv: [name, '--json'],
					host: merged.host,
					spawner: createRecordingSpawner().spawner,
					listProcesses: function none() {
						return []
					},
				})
				return { closed, worktree, lotFolder }
			} finally {
				// writable again: the suite removes what the case made
				chmodSync(lotFolder, 0o755)
			}
		}

		it('its only ignored file its own .dialecte/lot.json -> the worktree closes, the declaration archived in the lot folder', () => {
			const { closed, worktree, lotFolder } = landWithDeclarationThenClose()

			expect(closed.output).not.toContain('ignored files')
			expect(existsSync(worktree)).toBe(false)
			expect(readFileSync(join(lotFolder, 'lot.json'), 'utf8')).toBe(
				'{"accept":[{"case":"a","reason":"b"}]}\n',
			)
		})

		it('its .dialecte/lot pointing at another lot (new work started there) -> kept, the declaration named', () => {
			const { closed, worktree } = landWithDeclarationThenClose({ link: 'other' })

			expect(closed.output).toContain('.dialecte/lot.json')
			expect(existsSync(worktree)).toBe(true)
		})

		it('a lot.json already archived in the lot folder that differs from the worktree one -> archived beside it as lot.landed.json, that archive never overwritten, closed', () => {
			const { closed, worktree, lotFolder } = landWithDeclarationThenClose({
				archived: '{"accept":[]}\n',
			})

			expect({
				closed: closed.output.includes('"closed": true'),
				worktreeLeft: existsSync(worktree),
				archived: readFileSync(join(lotFolder, 'lot.json'), 'utf8'),
				landed: readFileSync(join(lotFolder, 'lot.landed.json'), 'utf8'),
			}).toEqual({
				closed: true,
				worktreeLeft: false,
				archived: '{"accept":[]}\n',
				landed: '{"accept":[{"case":"a","reason":"b"}]}\n',
			})
		})

		it('the archive copy cannot be written (a read-only lot folder) -> kept, nothing moved', () => {
			const { closed, worktree, lotFolder } = landWithDeclarationThenClose({ readOnly: true })

			expect(closed.output).toContain('"kept"')
			expect(existsSync(worktree)).toBe(true)
			expect(existsSync(join(lotFolder, 'lot.json'))).toBe(false)
		})

		it('another ignored file beside it -> still kept, that file named', () => {
			const { closed, worktree } = landWithDeclarationThenClose({
				extra: { 'notes.tmp': 'mine\n' },
			})

			expect(closed.output).toContain('notes.tmp')
			expect(closed.output).not.toContain('.dialecte/lot.json')
			expect(existsSync(worktree)).toBe(true)
		})
	},
)

describe('a landing lot, as the other lot verbs read it', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('lot status → next: lot review <lot> --no-open (no CI record of the landed head yet), also: lot close <entry>', () => {
		const { workspace } = landableLot()
		runLotLand({ cwd: workspace.repository, argv: ['0001-repo-x'], host: recordingHost().host })

		const status = runLot({ cwd: workspace.repository, argv: ['status', '0001-repo-x'] })

		expect(status.output).toContain('dialecte lot review 0001-repo-x --no-open')
		expect(status.output).toContain('dialecte lot close ')
	})

	it('lot stop → its change request closed (out of the queue), its entry abandoned, the lot canceled', () => {
		const { workspace, lotFolder } = landableLot()
		runLotLand({ cwd: workspace.repository, argv: ['0001-repo-x'], host: recordingHost().host })
		const { host, calls } = recordingHost()

		const stopped = lotStop({
			cwd: workspace.repository,
			argv: ['0001-repo-x', '--reason', 'not needed'],
			host,
		})

		expect(stopped.exitCode).toBe(0)
		expect(calls).toEqual(['close 7'])
		expect(stopped.output).toContain('change request #7 closed: out of the queue, never merged')
		expect(
			registeredEntryOf({ store: handoverStoreOf(workspace.repository), folder: lotFolder })?.state,
		).toBe('abandoned')
	})

	it('lot stop with its worktree gone and the host refusing the close → the refusal in the generic noun, nothing thrown', () => {
		const { workspace, worktree } = landableLot()
		runLotLand({ cwd: workspace.repository, argv: ['0001-repo-x'], host: recordingHost().host })
		rmSync(worktree, { recursive: true, force: true })
		const refusing = {
			...recordingHost().host,
			closeChangeRequest: () => ({ refusal: 'HTTP 502' }),
		}

		const stopped = lotStop({
			cwd: workspace.repository,
			argv: ['0001-repo-x', '--reason', 'not needed'],
			host: refusing,
		})

		expect(stopped.output).toContain(
			'lot stop: change request #7 could not be closed (HTTP 502): nothing stopped',
		)
	})

	it('a stopped (canceled) lot → lot land refuses it, nothing asked of the host', () => {
		const { workspace } = landableLot()
		lotStop({
			cwd: workspace.repository,
			argv: ['0001-repo-x', '--reason', 'not needed'],
			host: recordingHost().host,
		})
		const { host, calls } = recordingHost()

		const landed = runLotLand({ cwd: workspace.repository, argv: ['0001-repo-x'], host })

		expect(landed.exitCode).toBe(1)
		expect(landed.output).toContain('is canceled: only a working or ready lot lands')
		expect(calls).toEqual([])
	})
})
