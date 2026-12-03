/**
 * The base the base-aware rules of `dialecte rules` judge a change against: never skipped without a word. Outside a
 * lot, the gate's base in a scoped step, else the merge-base with the upstream base branch (also HEAD's own commit);
 * no base found refuses with the fix; `--no-base` skips them and says so; no commit or no repository says why.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { runHookIn } from '../../test/gate-hook.ts'
import {
	QUALITY_LOT_NAME,
	QUALITY_PACKAGE_JSON,
	SIZE_FILE,
	SIZE_RESIGNED_SOURCE,
	SIZE_SOURCE,
	TOTAL_FILE,
	TOTAL_OPTED_OUT_SOURCE,
	TOTAL_SOURCE,
} from '../../test/quality-workspace.constants.ts'
import { createQualityLot } from '../../test/quality-workspace.ts'
import { LOT_NAME } from '../../test/rules-lot-worktree.constants.ts'
import { createStackedLotWorktree } from '../../test/rules-lot-worktree.ts'
import { runGateIn } from '../../test/scratch-checks.ts'
import {
	cloneRepository,
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { NO_BASE_BRANCH_FOUND, NO_CONFIGURED_BASE_BRANCH } from '../lib/gate/gate-base.constants.ts'
import { GATE_SCOPE_VARIABLES } from '../lib/gate/selection.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { readQualityRecord, readQualityStanding } from '../lib/quality/quality-record.ts'
import { runRules } from './rules.ts'

import { describe, expect, it } from 'vitest'

import type { RuleFinding } from '../lib/rules/check-code-rules.types.ts'

const BASE = { [SIZE_FILE]: SIZE_SOURCE, [TOTAL_FILE]: TOTAL_SOURCE }

const FETCH = 'fetch the base branch (git fetch origin, then git remote set-head origin --auto)'
const FIX = {
	bare: `${FETCH}, or give one with --base <ref>; --no-base skips them`,
	step: `${FETCH}, or name it as dialecte.baseBranch in package.json`,
	lot: 'give one with --base <ref>; --no-base skips them',
	lotStep:
		'the lot base must read again (its stack parent in the store, or its base branch back); dialecte rules --base <ref> judges it by hand meanwhile',
	shallow: 'git fetch --unshallow',
}

/** The refusal of a run whose base-aware rules found no base: `why`, then `fix`. */
function refusalOf(params: { why: string; fix: string }): string {
	return `rules: no base for the base-aware rules: ${params.why}. Fix: ${params.fix} (exit 2)`
}

/** A machine with no forbidden words list of its own. */
function machineOf(): Record<string, string> {
	return { XDG_CONFIG_HOME: temporaryFolder('dialecte-config-') }
}

/** The scoped gate step's variables on `root`: its changed list `files`, the gate base `base`, its selection path. */
function gateStepOf(params: { files: string[]; base: string }): Record<string, string> {
	const changed = join(temporaryFolder('dialecte-changed-'), 'changed')
	writeFiles({
		root: '/',
		files: { [changed.slice(1)]: params.files.map((file) => `${file}\0`).join('') },
	})
	return {
		...machineOf(),
		[GATE_SCOPE_VARIABLES.changed]: changed,
		[GATE_SCOPE_VARIABLES.tree]: 'b'.repeat(40),
		[GATE_SCOPE_VARIABLES.selection]: join(
			temporaryFolder('dialecte-selection-'),
			'selection.json',
		),
		[GATE_SCOPE_VARIABLES.base]: params.base,
	}
}

/** The empty tree's id in `root`. */
function emptyTreeOf(root: string): string {
	return git({ root, args: ['hash-object', '-t', 'tree', '/dev/null'] }).trim()
}

/** The full and short commit `revision` names in `root`. */
function idsOf(params: { root: string; revision: string }): { full: string; short: string } {
	return {
		full: git({ root: params.root, args: ['rev-parse', params.revision] }).trim(),
		short: git({ root: params.root, args: ['rev-parse', '--short', params.revision] }).trim(),
	}
}

/** A package on `main` with `BASE` committed (README first), the checkout on main. */
function packageOnMain(): string {
	return createScratchRepository({ 'package.json': QUALITY_PACKAGE_JSON, ...BASE })
}

/** What one run shows and leaves: its exit, its quality lines and json line, its first line, the record. */
type Observed = {
	exitCode: number
	firstLine: string
	qualityLines: string[]
	jsonQualityLine: unknown
	jsonHasQuality: boolean
	files: string[]
	sharedExports: string[]
	rules: string[]
	recordBase: unknown
}

/** `rules argv` in `root` with `environment`, in text and in `--json`; a throw reads as exit -1 with its message. */
function observe(params: {
	root: string
	argv: string[]
	environment: Record<string, string>
}): Observed {
	const text = runCaught({ ...params, argv: params.argv })
	const json = runCaught({ ...params, argv: [...params.argv, '--json'] })
	const parsed = (() => {
		try {
			return JSON.parse(json.output) as {
				files?: string[]
				findings?: RuleFinding[]
				qualityLine?: string
				quality?: { sharedExports: { name: string }[] }
			}
		} catch {
			return {}
		}
	})()
	const lines = text.output.split('\n')
	return {
		exitCode: text.exitCode,
		firstLine: lines[0] ?? '',
		qualityLines: lines.filter((line) => line.startsWith('quality: ')),
		jsonQualityLine: parsed.qualityLine,
		jsonHasQuality: parsed.quality !== undefined,
		files: parsed.files ?? [],
		sharedExports: (parsed.quality?.sharedExports ?? []).map((shared) => shared.name),
		rules: [...new Set((parsed.findings ?? []).map((finding) => finding.rule))].sort(),
		recordBase: (() => {
			try {
				return readQualityRecord(params.root)?.base
			} catch {
				return 'unreadable'
			}
		})(),
	}
}

/** `rules argv` in `root`; a throw reads as exit -1 with its message. */
function runCaught(params: { root: string; argv: string[]; environment: Record<string, string> }): {
	exitCode: number
	output: string
} {
	try {
		return runRules({ cwd: params.root, argv: params.argv, environment: params.environment })
	} catch (error) {
		return { exitCode: -1, output: String(error) }
	}
}

/** A clone of a package on `main` (origin's `main` its upstream), and that origin. */
function cloneOfPackage(): { origin: string; root: string } {
	const origin = packageOnMain()
	const root = cloneRepository({ origin, into: join(temporaryFolder('dialecte-clone-'), 'clone') })
	return { origin, root }
}

/** `files` written in `root` and committed there. */
function commitOn(params: { root: string; files: Record<string, string> }): void {
	writeFiles(params)
	git({ root: params.root, args: ['add', '-A'] })
	git({ root: params.root, args: ['commit', '-q', '-m', 'chore: more'] })
}

type Case = {
	make: () => string
	argv?: string[]
	environment?: (root: string) => Record<string, string>
	expected: (root: string) => Partial<Observed>
}

/** One table of cases, each run on its own scratch repository. */
function runCases(cases: Record<string, Case>): void {
	for (const [title, testCase] of Object.entries(cases))
		it(title, () => {
			const root = testCase.make()
			const environment = testCase.environment?.(root) ?? machineOf()

			const observed = observe({ root, argv: testCase.argv ?? [], environment })

			expect(observed).toMatchObject(testCase.expected(root))
		})
}

describe(
	'dialecte rules outside a lot: the base-aware rules judge against the upstream base',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		runCases({
			'a bare run on main, the change uncommitted → judged since HEAD (base-branch), listed and recorded':
				{
					make: () => {
						const root = packageOnMain()
						writeFiles({ root, files: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE } })
						return root
					},
					expected: (root) => {
						const head = idsOf({ root, revision: 'HEAD' })
						return {
							exitCode: 0,
							qualityLines: [`quality: since ${head.short} (base-branch)`],
							sharedExports: ['sizeOf'],
							recordBase: { commit: head.full, source: 'base-branch' },
						}
					},
				},
			'a bare run on main, nothing changed → judged since HEAD (base-branch), nothing found': {
				make: packageOnMain,
				expected: (root) => ({
					exitCode: 0,
					qualityLines: [`quality: since ${idsOf({ root, revision: 'HEAD' }).short} (base-branch)`],
					sharedExports: [],
				}),
			},
			"local main one commit ahead of origin's, the change in that commit → judged since origin/main, listed":
				{
					make: () => {
						const origin = packageOnMain()
						const root = cloneRepository({
							origin,
							into: join(temporaryFolder('dialecte-clone-'), 'clone'),
						})
						writeFiles({ root, files: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE } })
						git({ root, args: ['commit', '-q', '-am', 'feat: resign'] })
						return root
					},
					expected: (root) => ({
						exitCode: 0,
						qualityLines: [
							`quality: since ${idsOf({ root, revision: 'origin/main' }).short} (base-branch)`,
						],
						sharedExports: ['sizeOf'],
					}),
				},
			'a feature branch, the change committed on it → judged since the merge-base with main (base-branch), listed':
				{
					make: () => {
						const root = packageOnMain()
						git({ root, args: ['checkout', '-q', '-b', 'feat/x'] })
						writeFiles({ root, files: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE } })
						git({ root, args: ['commit', '-q', '-am', 'feat: resign'] })
						return root
					},
					expected: (root) => {
						const main = idsOf({ root, revision: 'main' })
						return {
							exitCode: 0,
							qualityLines: [`quality: since ${main.short} (base-branch)`],
							sharedExports: ['sizeOf'],
							recordBase: { commit: main.full, source: 'base-branch' },
						}
					},
				},
			"local main behind origin's, the change uncommitted → judged since the merge-base, HEAD itself, listed":
				{
					make: () => {
						const { origin, root } = cloneOfPackage()
						commitOn({ root: origin, files: { 'notes.md': 'more\n' } })
						git({ root, args: ['fetch', '-q'] })
						writeFiles({ root, files: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE } })
						return root
					},
					expected: (root) => ({
						exitCode: 0,
						qualityLines: [
							`quality: since ${idsOf({ root, revision: 'HEAD' }).short} (base-branch)`,
						],
						sharedExports: ['sizeOf'],
					}),
				},
			"local main diverged from origin's, the change in the local commit → judged since the merge-base, listed":
				{
					make: () => {
						const { origin, root } = cloneOfPackage()
						commitOn({ root: origin, files: { 'notes.md': 'more\n' } })
						commitOn({ root, files: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE } })
						git({ root, args: ['fetch', '-q'] })
						return root
					},
					expected: (root) => ({
						exitCode: 0,
						qualityLines: [
							`quality: since ${idsOf({ root, revision: 'HEAD~1' }).short} (base-branch)`,
						],
						sharedExports: ['sizeOf'],
					}),
				},
			'no base branch, no release tag → exit 2 naming why and the fix, nothing judged nor recorded':
				{
					make: () =>
						createQualityLot({
							base: BASE,
							uncommitted: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE },
							link: false,
							baseBranch: 'absent',
						}).root,
					expected: () => ({
						exitCode: 2,
						firstLine: refusalOf({ why: NO_BASE_BRANCH_FOUND, fix: FIX.bare }),
						recordBase: undefined,
					}),
				},
			'no base branch, a release tag on the commit before the change → still exit 2: a tag is never the quality base':
				{
					make: () => {
						const { root } = createQualityLot({
							base: BASE,
							uncommitted: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE },
							link: false,
							baseBranch: 'absent',
						})
						git({ root, args: ['tag', '@dialecte/demo@v0.1.0', 'HEAD'] })
						return root
					},
					expected: () => ({
						exitCode: 2,
						firstLine: refusalOf({ why: NO_BASE_BRANCH_FOUND, fix: FIX.bare }),
					}),
				},
			'dialecte.baseBranch naming no branch → exit 2, that refusal the why': {
				make: () => {
					const root = createScratchRepository({
						'package.json': `${JSON.stringify({
							name: '@dialecte/demo',
							dialecte: { profile: 'contributor', baseBranch: 'develop' },
						})}\n`,
						...BASE,
					})
					writeFiles({ root, files: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE } })
					return root
				},
				expected: () => ({
					exitCode: 2,
					firstLine: refusalOf({
						why: fillMessage({
							template: NO_CONFIGURED_BASE_BRANCH,
							values: { branch: 'develop' },
						}),
						fix: FIX.bare,
					}),
				}),
			},
			'an orphan branch checked out, main present → exit 2: HEAD shares no commit with main': {
				make: () => {
					const root = packageOnMain()
					git({ root, args: ['checkout', '-q', '--orphan', 'other'] })
					git({ root, args: ['commit', '-q', '-m', 'chore: other start'] })
					return root
				},
				expected: () => ({
					exitCode: 2,
					firstLine: refusalOf({
						why: 'HEAD shares no commit with refs/heads/main',
						fix: FIX.bare,
					}),
				}),
			},
			'a shallow clone with no merge-base → exit 2 naming the shallow clone and git fetch --unshallow':
				{
					make: () => {
						const origin = packageOnMain()
						git({ root: origin, args: ['checkout', '-q', '-b', 'feat/x'] })
						commitOn({ root: origin, files: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE } })
						git({ root: origin, args: ['checkout', '-q', 'main'] })
						commitOn({ root: origin, files: { 'notes.md': 'more\n' } })
						const root = join(temporaryFolder('dialecte-shallow-'), 'clone')
						const cloneArgs = ['--depth', '1', '--no-single-branch', `file://${origin}`, root]
						// dialecte-allow raw-git-repository: a depth-1 clone that never commits, which no scratch helper makes
						git({ root: origin, args: ['clone', '-q', ...cloneArgs] })
						git({ root, args: ['checkout', '-q', 'feat/x'] })
						return root
					},
					expected: () => ({
						exitCode: 2,
						firstLine: refusalOf({
							why: 'a shallow clone: no merge-base with refs/remotes/origin/main in its history',
							fix: FIX.shallow,
						}),
					}),
				},
			'--no-base, no base branch → no base-aware rule, quality: not run (--no-base), an opt-out never unused, nothing recorded':
				{
					make: () =>
						createQualityLot({
							base: BASE,
							uncommitted: {
								[SIZE_FILE]: SIZE_RESIGNED_SOURCE,
								[TOTAL_FILE]: TOTAL_OPTED_OUT_SOURCE,
							},
							link: false,
							baseBranch: 'absent',
						}).root,
					argv: ['--no-base'],
					expected: () => ({
						exitCode: 0,
						qualityLines: ['quality: not run (--no-base)'],
						jsonQualityLine: 'quality: not run (--no-base)',
						jsonHasQuality: false,
						rules: expect.not.arrayContaining(['unused-allow']),
						recordBase: undefined,
					}),
				},
			'--no-base with --base main → exit 2, give one of them': {
				make: packageOnMain,
				argv: ['--no-base', '--base', 'main'],
				expected: () => ({
					exitCode: 2,
					firstLine: 'rules --base <ref> and --no-base: give one of them (exit 2)',
				}),
			},
			'--no-base with a file given → the file judged, the not-run line': {
				make: () =>
					createQualityLot({
						base: BASE,
						uncommitted: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE },
						link: false,
						baseBranch: 'absent',
					}).root,
				argv: ['--no-base', SIZE_FILE],
				expected: () => ({
					qualityLines: ['quality: not run (--no-base)'],
					files: [SIZE_FILE],
				}),
			},
			'no commit yet, a file given → quality: not run (no commit yet)': {
				make: () => {
					const root = temporaryFolder('dialecte-unborn-')
					// dialecte-allow raw-git-repository: a repository with no commit at all, which no scratch helper makes
					git({ root, args: ['init', '-q', '-b', 'main'] })
					writeFiles({ root, files: { 'package.json': QUALITY_PACKAGE_JSON, ...BASE } })
					return root
				},
				argv: [SIZE_FILE],
				expected: () => ({ qualityLines: ['quality: not run (no commit yet)'] }),
			},
			'a folder outside any git work tree, a file given → quality: not run (not a git repository)':
				{
					make: () => {
						const root = temporaryFolder('dialecte-plain-')
						writeFiles({ root, files: { 'package.json': QUALITY_PACKAGE_JSON, ...BASE } })
						return root
					},
					argv: [SIZE_FILE],
					expected: () => ({ qualityLines: ['quality: not run (not a git repository)'] }),
				},
		})
	},
)

describe(
	'dialecte rules as a scoped gate step outside a lot: the gate base first',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		runCases({
			'the gate base an ancestor older than the merge-base → judged since it (gate), recorded so': {
				make: () =>
					createQualityLot({
						earlier: { 'notes.md': 'notes\n' },
						base: BASE,
						uncommitted: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE },
						link: false,
					}).root,
				environment: (root) =>
					gateStepOf({ files: [SIZE_FILE], base: idsOf({ root, revision: 'HEAD~1' }).full }),
				expected: (root) => {
					const older = idsOf({ root, revision: 'HEAD~1' })
					return {
						qualityLines: [`quality: since ${older.short} (gate)`],
						recordBase: { commit: older.full, source: 'gate' },
					}
				},
			},
			'the gate base the empty tree (gate --release), main present → judged since the merge-base (base-branch)':
				{
					make: () =>
						createQualityLot({
							base: BASE,
							uncommitted: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE },
							link: false,
						}).root,
					environment: (root) => gateStepOf({ files: [SIZE_FILE], base: emptyTreeOf(root) }),
					expected: (root) => ({
						qualityLines: [
							`quality: since ${idsOf({ root, revision: 'HEAD' }).short} (base-branch)`,
						],
						sharedExports: ['sizeOf'],
					}),
				},
			'the gate base naming no commit → exit 2 with the step fix': {
				make: () =>
					createQualityLot({
						base: BASE,
						uncommitted: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE },
						link: false,
					}).root,
				environment: () => gateStepOf({ files: [SIZE_FILE], base: 'f'.repeat(40) }),
				expected: () => ({
					exitCode: 2,
					firstLine: refusalOf({
						why: `the gate's base ${'f'.repeat(40)} names no commit`,
						fix: FIX.step,
					}),
				}),
			},
			'no base branch, the gate base the empty tree → exit 2 with the step fix, never --no-base': {
				make: () =>
					createQualityLot({
						base: BASE,
						uncommitted: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE },
						link: false,
						baseBranch: 'absent',
					}).root,
				environment: (root) => gateStepOf({ files: [SIZE_FILE], base: emptyTreeOf(root) }),
				expected: () => ({
					exitCode: 2,
					firstLine: refusalOf({ why: NO_BASE_BRANCH_FOUND, fix: FIX.step }),
				}),
			},
		})

		it('a refusing scoped step writes no selection', () => {
			const { root } = createQualityLot({
				base: BASE,
				uncommitted: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE },
				link: false,
				baseBranch: 'absent',
			})
			const environment = gateStepOf({ files: [SIZE_FILE], base: emptyTreeOf(root) })

			const result = runRules({ cwd: root, argv: [], environment })

			expect({
				exitCode: result.exitCode,
				selection: existsSync(environment[GATE_SCOPE_VARIABLES.selection]),
			}).toEqual({ exitCode: 2, selection: false })
		})
	},
)

describe('dialecte rules in a lot with no lot base', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	runCases({
		'a stacked lot whose parent the store does not hold → exit 2 naming the lot, the lot fix': {
			make: () => createStackedLotWorktree({ parent: 'unreadable' }).root,
			expected: () => ({
				exitCode: 2,
				firstLine: expect.stringMatching(
					new RegExp(
						`^rules: no base for the base-aware rules: the lot ${LOT_NAME}: .+\\. Fix: ${escapeRegExp(FIX.lot)} \\(exit 2\\)$`,
					),
				),
			}),
		},
		'the same lot as a scoped gate step → exit 2 with the lot-step fix': {
			make: () => createStackedLotWorktree({ parent: 'unreadable' }).root,
			environment: (root) =>
				gateStepOf({ files: ['src/widget/add-widget.test.ts'], base: emptyTreeOf(root) }),
			expected: () => ({
				exitCode: 2,
				firstLine: expect.stringMatching(
					new RegExp(
						`^rules: no base for the base-aware rules: the lot ${LOT_NAME}: .+\\. Fix: ${escapeRegExp(FIX.lotStep)} \\(exit 2\\)$`,
					),
				),
			}),
		},
		'a lot, no base branch, HEAD not holding the commit it was cut at → exit 2: no lot base': {
			make: () => {
				const { root } = createQualityLot({
					base: BASE,
					uncommitted: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE },
					baseBranch: 'absent',
				})
				git({ root, args: ['checkout', '-q', '--orphan', 'other'] })
				git({ root, args: ['commit', '-q', '-am', 'chore: other start'] })
				return root
			},
			expected: () => ({
				exitCode: 2,
				firstLine: refusalOf({
					why: `the lot ${QUALITY_LOT_NAME} has no lot base: no base branch found, and HEAD does not hold the commit it was started at`,
					fix: FIX.lot,
				}),
			}),
		},
		'a lot, no base branch, a release tag on the commit it was cut at → exit 2: a release tag is never the quality base':
			{
				make: () => {
					const { root } = createQualityLot({
						base: BASE,
						uncommitted: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE },
						baseBranch: 'absent',
					})
					git({ root, args: ['tag', '@dialecte/demo@v0.1.0', 'HEAD'] })
					return root
				},
				expected: () => ({
					exitCode: 2,
					firstLine: refusalOf({
						why: `the lot ${QUALITY_LOT_NAME} has no lot base: no base branch found, and its release tag @dialecte/demo@v0.1.0 is never the quality base`,
						fix: FIX.lot,
					}),
				}),
			},
	})
})

describe(
	'the card reads the base rules judged against',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it('a bare run on main with the change uncommitted → the card calls its record current', () => {
			const root = packageOnMain()
			writeFiles({ root, files: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE } })
			runRules({ cwd: root, argv: [], environment: machineOf() })
			const stateHash = readQualityRecord(root)?.stateHash ?? 'no record'

			const standing = readQualityStanding({ root, stateHash })

			expect(standing.lists.kind).toBe('current')
		})

		it('a scoped step judged since an older gate base → the card never calls that record current', () => {
			const { root } = createQualityLot({
				earlier: { 'notes.md': 'notes\n' },
				base: BASE,
				uncommitted: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE },
				link: false,
			})
			const environment = gateStepOf({
				files: [SIZE_FILE],
				base: idsOf({ root, revision: 'HEAD~1' }).full,
			})
			runRules({ cwd: root, argv: [], environment })
			const record = readQualityRecord(root)

			const standing = readQualityStanding({ root, stateHash: record?.stateHash ?? 'no record' })

			expect({ source: record?.base.source, kind: standing.lists.kind }).toEqual({
				source: 'gate',
				kind: 'other-tree',
			})
		})
	},
)

describe(
	'a commit hook in a repository with no base branch',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it('a staged change → the hook fails at rules with the refusal and the step fix', async () => {
			const root = createScratchRepository({
				'package.json': `${JSON.stringify({
					name: '@dialecte/demo',
					dialecte: {
						profile: 'contributor',
						gate: { hook: [{ name: 'rules', run: 'dialecte rules', scoped: true }] },
					},
				})}\n`,
				'.gitignore': 'node_modules\n',
				...BASE,
			})
			git({ root, args: ['branch', '-m', 'main', 'trunk'] })
			writeFiles({ root, files: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE } })
			git({ root, args: ['add', '-A'] })

			const result = await runHookIn({ cwd: root })

			expect({
				exitCode: result.exitCode,
				refused: result.output.includes(refusalOf({ why: NO_BASE_BRANCH_FOUND, fix: FIX.step })),
			}).toEqual({ exitCode: 1, refused: true })
		})
	},
)

describe('the gate outside a lot', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('gate --fast outside a lot → fails at rules, the refusal and the step fix in its last lines', async () => {
		const root = createScratchRepository({
			'package.json': `${JSON.stringify({
				name: '@dialecte/demo',
				dialecte: {
					profile: 'contributor',
					gate: { fast: [{ name: 'rules', run: 'dialecte rules', scoped: true }] },
				},
			})}\n`,
			'.gitignore': 'node_modules\n',
			...BASE,
		})
		git({ root, args: ['branch', '-m', 'main', 'trunk'] })
		writeFiles({ root, files: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE } })

		const result = await runGateIn({ cwd: root, argv: ['--fast'] })

		expect({
			exitCode: result.exitCode,
			refused: result.output.includes(refusalOf({ why: NO_BASE_BRANCH_FOUND, fix: FIX.step })),
		}).toEqual({ exitCode: 1, refused: true })
	})

	it('the first commit, no commit yet → the hook passes rules, never refused for a base (the not-run line is the step’s own, as a bare run shows)', async () => {
		const root = join(temporaryFolder('dialecte-unborn-'), 'pkg')
		const cwd = temporaryFolder('dialecte-unborn-cwd-')
		// dialecte-allow raw-git-repository: a repository with no commit at all, which no scratch helper makes
		git({ root: cwd, args: ['init', '-q', '-b', 'main', root] })
		writeFiles({
			root,
			files: {
				'package.json': `${JSON.stringify({
					name: '@dialecte/demo',
					dialecte: {
						profile: 'contributor',
						gate: { hook: [{ name: 'rules', run: 'dialecte rules', scoped: true }] },
					},
				})}\n`,
				'.gitignore': 'node_modules\n',
				...BASE,
			},
		})
		git({ root, args: ['add', '-A'] })

		const result = await runHookIn({ cwd: root })

		expect({
			exitCode: result.exitCode,
			refused: result.output.includes('no base for the base-aware rules'),
		}).toEqual({ exitCode: 0, refused: false })
	})
})

/** `text` with every regular-expression character escaped. */
function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
