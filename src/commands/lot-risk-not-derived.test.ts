/**
 * `dialecte lot risk <folder> --effort` while the risk class cannot be derived now: it counts as high, so an effort
 * below it without `--reason` is refused, exit 2, nothing recorded, the line naming why no class is derived; an older
 * recorded class is never read in its place.
 * Each case runs on a real scratch repository holding a change of a shared area (class high), beside a hand-over folder
 * whose last recorded class is light.
 */
import { readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { deleteBlobObject } from '../../test/blob-gone.ts'
import { createStationLot } from '../../test/lot-station-workspace.ts'
import {
	createScratchRepository,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLotRisk } from './lot-risk.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const PACKAGE_JSON = `{
	"name": "scratch",
	"version": "1.0.0",
	"bin": { "scratch": "scratch.js" },
	"dialecte": { "risk": { "high": ["src/lib/store/**"] } }
}
`

/** A class recorded before the change: the effort of every case is not below it. */
const RECORDED_LIGHT =
	'{"schema":1,"kind":"derived","at":"2026-11-13T08:00:00.000Z","class":"light","reasons":[{"kind":"size","detail":"1 lines in 1 files"}],"from":"snapshot"}\n'

const NOW = new Date('2026-11-13T09:00:00.000Z')

/** A repository whose working files change a shared area, and a hand-over folder with the light class recorded. */
function changedRepository(): { root: string; folder: string } {
	const root = realpathSync(createScratchRepository({ 'package.json': PACKAGE_JSON }))
	writeFiles({ root, files: { 'src/lib/store/publish.ts': 'export const published = 1\n' } })
	const folder = temporaryFolder('dialecte-risk-not-derived-')
	writeFiles({ root: folder, files: { 'risk.jsonl': RECORDED_LIGHT } })
	return { root, folder }
}

/** The answer of `lot risk --effort` (low unless named) with the words `extra`, and what `risk.jsonl` holds after it. */
function effortOf(params: { cwd: string; folder: string; effort?: string; extra?: string[] }) {
	const { cwd, folder, effort = 'low', extra = [] } = params
	const answered = runLotRisk({
		cwd,
		argv: [folder, '--effort', effort, '--by', 'person-a', ...extra],
		now: NOW,
	})
	return { ...answered, recorded: readFileSync(join(folder, 'risk.jsonl'), 'utf8') }
}

describe(
	'lot risk --effort: the class cannot be derived now',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each<[string, (root: string) => void, (root: string) => string]>([
			[
				'a package.json that is not JSON',
				(root) => writeFiles({ root, files: { 'package.json': '{ not json\n' } }),
				(root) =>
					`${root}/package.json cannot be read: it is not JSON; fix it, then run the command again`,
			],
			[
				'a package.json whose dialecte.risk.high is a text',
				(root) =>
					writeFiles({
						root,
						files: { 'package.json': '{ "dialecte": { "risk": { "high": "src/**" } } }\n' },
					}),
				(root) =>
					`${root}/package.json cannot be read: "dialecte.risk.high" must be a list of globs; fix it, then run the command again`,
			],
			[
				'a base git cannot read',
				(root) => deleteBlobObject({ root, commit: 'HEAD', path: 'package.json' }),
				(root) =>
					`the shared areas of the base cannot be read: git show HEAD:./package.json in ${root}`,
			],
		])('%s, no --reason -> refused naming why, nothing recorded', (_name, spoil, problem) => {
			const { root, folder } = changedRepository()
			spoil(root)

			expect(effortOf({ cwd: root, folder })).toEqual({
				exitCode: 2,
				output: `lot risk: effort low is below risk class high (assumed, no class derived): repair what this line names, or add --reason <text>: risk class not derived: ${problem(root)}`,
				recorded: RECORDED_LIGHT,
			})
		})

		it('a store lot whose worktree is gone, no --reason -> refused naming the worktree, nothing recorded', () => {
			const lot = createStationLot()
			writeFiles({ root: lot.lotFolder, files: { 'risk.jsonl': RECORDED_LIGHT } })

			expect(effortOf({ cwd: lot.cwd, folder: lot.lotFolder })).toEqual({
				exitCode: 2,
				output: `lot risk: effort low is below risk class high (assumed, no class derived): repair what this line names, or add --reason <text>: risk class not derived: lot ${lot.name}'s worktree ${lot.worktree} is no git work tree: no tree to read, nothing written`,
				recorded: RECORDED_LIGHT,
			})
		})

		it('a folder with no identity, run outside any work tree, no --reason -> refused naming where it ran', () => {
			const { folder } = changedRepository()
			const cwd = temporaryFolder('dialecte-risk-no-tree-')

			expect(effortOf({ cwd, folder })).toEqual({
				exitCode: 2,
				output: `lot risk: effort low is below risk class high (assumed, no class derived): repair what this line names, or add --reason <text>: risk class not derived: ${cwd} is in no git work tree`,
				recorded: RECORDED_LIGHT,
			})
		})

		// guard: green at the base too
		it('a package.json that is not JSON, with --reason -> recorded with its reason', () => {
			const { root, folder } = changedRepository()
			writeFiles({ root, files: { 'package.json': '{ not json\n' } })

			expect(effortOf({ cwd: root, folder, extra: ['--reason', 'a rename only'] })).toEqual({
				exitCode: 0,
				output: `lot risk: effort low recorded by person-a - ${join(folder, 'risk.jsonl')}`,
				recorded: `${RECORDED_LIGHT}{"schema":1,"kind":"effort","at":"2026-11-13T09:00:00.000Z","effort":"low","by":"person-a","reason":"a rename only"}\n`,
			})
		})

		it('a package.json that is not JSON, medium, no --reason -> refused, below the class assumed', () => {
			const { root, folder } = changedRepository()
			writeFiles({ root, files: { 'package.json': '{ not json\n' } })

			expect(effortOf({ cwd: root, folder, effort: 'medium' })).toEqual({
				exitCode: 2,
				output: `lot risk: effort medium is below risk class high (assumed, no class derived): repair what this line names, or add --reason <text>: risk class not derived: ${root}/package.json cannot be read: it is not JSON; fix it, then run the command again`,
				recorded: RECORDED_LIGHT,
			})
		})

		// guard: green at the base too
		it('a package.json that is not JSON, high, no --reason -> recorded', () => {
			const { root, folder } = changedRepository()
			writeFiles({ root, files: { 'package.json': '{ not json\n' } })

			expect(effortOf({ cwd: root, folder, effort: 'high' })).toEqual({
				exitCode: 0,
				output: `lot risk: effort high recorded by person-a - ${join(folder, 'risk.jsonl')}`,
				recorded: `${RECORDED_LIGHT}{"schema":1,"kind":"effort","at":"2026-11-13T09:00:00.000Z","effort":"high","by":"person-a"}\n`,
			})
		})

		// guard: green at the base too
		it('every file readable, no --reason -> refused as below the class derived now, not the recorded one', () => {
			const { root, folder } = changedRepository()

			expect(effortOf({ cwd: root, folder })).toEqual({
				exitCode: 2,
				output: 'lot risk: effort low is below risk class high: add --reason <text>',
				recorded: RECORDED_LIGHT,
			})
		})
	},
)
