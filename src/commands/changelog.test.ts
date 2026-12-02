/** `dialecte changelog check | release <version>`: the fragments read, then folded into CHANGELOG.md. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { createScratchRepository, git, writeFiles } from '../../test/scratch-repository.ts'
import { SHORT_SHA_LENGTH } from '../lib/gate-records/gate-records.constants.ts'
import { runChangelog } from './changelog.ts'

import { describe, expect, it } from 'vitest'

const CHANGELOG =
	'# Changelog\n\n## [Unreleased]\n\n## [0.7.0] - 2026-11-14\n\n### Added\n\n- old.\n'

const CHANGELOG_RELEASE_ALTERED =
	'# Changelog\n\n## [Unreleased]\n\n## [0.7.0] - 2026-11-14\n\n### Added\n\n- old.\n- slipped in.\n'

const CHANGELOG_REFOLDABLE =
	'# Changelog\n\n## [Unreleased]\n\n## [0.8.0] - 2026-11-15\n\nSummary kept.\n\n### Added\n\n- first.\n\n## [0.7.0] - 2026-11-14\n\n### Added\n\n- old.\n'

const CHANGELOG_NEWER_SECTION =
	'# Changelog\n\n## [Unreleased]\n\n## [0.9.0] - 2026-11-15\n\n### Added\n\n- newer.\n\n## [0.8.0] - 2026-11-15\n\nSummary kept.\n\n### Added\n\n- first.\n\n## [0.7.0] - 2026-11-14\n\n### Added\n\n- old.\n'

const CHANGELOG_UNREADABLE_SECTION =
	'# Changelog\n\n## [Unreleased]\n\n## [0.8.0] - 2026-11-15\n\nSummary kept.\n\n### Added\n\n    <!--\n\n- **Breaking:** z\n\n## [0.7.0] - 2026-11-14\n\n### Added\n\n- old.\n'

const CHANGELOG_UNRELEASED_BREAKING =
	'# Changelog\n\n## [Unreleased]\n\n### Added\n\n- **Breaking:** u.\n\n## [0.8.0] - 2026-11-15\n\nSummary kept.\n\n### Added\n\n- first.\n\n## [0.7.0] - 2026-11-14\n\n### Added\n\n- old.\n'

const CHANGELOG_EXISTING_BREAKING =
	'# Changelog\n\n## [Unreleased]\n\n## [0.8.0] - 2026-11-15\n\nSummary kept.\n\n### Added\n\n- **Breaking:** old break.\n\n## [0.7.0] - 2026-11-14\n\n### Added\n\n- old.\n'

const CHANGELOG_REFOLDED =
	'# Changelog\n\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\nSummary kept.\n\n### Added\n\n- first.\n- a.\n\n## [0.7.0] - 2026-11-14\n\n### Added\n\n- old.\n'

const RELEASE_ARGV = ['release', '0.8.0', '--date', '2026-11-16']

/**
 * A package whose base branch (main) holds `CHANGELOG`, and whose branch `feature` holds `branchChangelog` as the
 * change's own newest section, with the fragments given written and not committed.
 */
function featurePackage(params: {
	branchChangelog: string
	fragments: Record<string, string>
}): string {
	const root = packageWith({})
	git({ root, args: ['checkout', '-q', '-b', 'feature'] })
	writeFiles({ root, files: { 'CHANGELOG.md': params.branchChangelog } })
	git({ root, args: ['commit', '-q', '-am', 'feat: the release section'] })
	writeFiles({ root, files: params.fragments })
	return root
}

/** A package with the changelog and the fragments given. */
function packageWith(fragments: Record<string, string>): string {
	return createScratchRepository({ 'CHANGELOG.md': CHANGELOG, ...fragments })
}

describe('dialecte changelog', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('check, two valid fragments → exit 0, one line counting them', () => {
		const root = packageWith({
			'changes/a.md': '### Added\n\n- a.\n',
			'changes/b.md': '### Fixed\n\n- b.\n',
		})

		expect(runChangelog({ cwd: root, argv: ['check'] })).toEqual({
			exitCode: 0,
			output: 'changelog: 2 fragments, every one readable',
		})
	})

	it('check, a fragment with an unknown heading → exit 1 naming the file and the problem', () => {
		const root = packageWith({ 'changes/a.md': '### Improved\n\n- a.\n' })

		expect(runChangelog({ cwd: root, argv: ['check'] })).toEqual({
			exitCode: 1,
			output:
				'changelog: changes/a.md: heading "### Improved" is no section: Added, Changed, Deprecated, Removed, Fixed, Security',
		})
	})

	it('release 0.8.0 --date 2026-11-16 → CHANGELOG.md holds the new version, the fragments are deleted, one line says so', () => {
		const root = packageWith({ 'changes/a.md': '### Added\n\n- a.\n' })

		const result = runChangelog({
			cwd: root,
			argv: ['release', '0.8.0', '--date', '2026-11-16'],
		})

		expect(result).toEqual({
			exitCode: 0,
			output:
				'changelog: 0.8.0 - 2026-11-16 written in CHANGELOG.md, 1 fragment folded and deleted',
		})
		expect(readFileSync(join(root, 'CHANGELOG.md'), 'utf8')).toBe(
			'# Changelog\n\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\n### Added\n\n- a.\n\n## [0.7.0] - 2026-11-14\n\n### Added\n\n- old.\n',
		)
		expect(existsSync(join(root, 'changes/a.md'))).toBe(false)
	})

	it('release with a fragment and a no-entry note → the fragment folded, both deleted', () => {
		const root = packageWith({
			'changes/a.md': '### Added\n\n- a.\n',
			'changes/b.none.md': 'a wording fix\n',
		})

		const result = runChangelog({
			cwd: root,
			argv: ['release', '0.8.0', '--date', '2026-11-16'],
		})

		expect(result.exitCode).toBe(0)
		expect(existsSync(join(root, 'changes/a.md'))).toBe(false)
		expect(existsSync(join(root, 'changes/b.none.md'))).toBe(false)
	})

	it('release with a fragment that cannot be read → exit 1, CHANGELOG.md and the fragments untouched', () => {
		const root = packageWith({
			'changes/a.md': '### Added\n\n- a.\n',
			'changes/b.md': 'loose\n',
		})

		const result = runChangelog({
			cwd: root,
			argv: ['release', '0.8.0', '--date', '2026-11-16'],
		})

		expect(result.exitCode).toBe(1)
		expect(readFileSync(join(root, 'CHANGELOG.md'), 'utf8')).toBe(CHANGELOG)
		expect(existsSync(join(root, 'changes/a.md'))).toBe(true)
	})

	it('check, the Unreleased part holding a heading that is no section → exit 1 naming it', () => {
		const root = createScratchRepository({
			'CHANGELOG.md': '# Changelog\n\n## [Unreleased]\n\n### Improved\n\n- x.\n',
		})

		expect(runChangelog({ cwd: root, argv: ['check'] })).toEqual({
			exitCode: 1,
			output:
				'changelog: the Unreleased part of CHANGELOG.md: heading "### Improved" is no section: Added, Changed, Deprecated, Removed, Fixed, Security',
		})
	})

	it('release in a package without CHANGELOG.md → exit 1, refused with one line, the fragment kept', () => {
		const root = createScratchRepository({
			'changes/a.md': '### Added\n\n- a.\n',
		})

		expect(
			runChangelog({
				cwd: root,
				argv: ['release', '0.8.0', '--date', '2026-11-16'],
			}),
		).toEqual({
			exitCode: 1,
			output:
				'changelog: no CHANGELOG.md in the package: write one holding ## [Unreleased], then run again',
		})
		expect(existsSync(join(root, 'changes/a.md'))).toBe(true)
	})

	it("changelog check --base a revision whose released sections equal the tree's → exit 0", () => {
		const root = packageWith({})
		const base = git({ root, args: ['rev-parse', 'HEAD'] }).trim()

		expect(runChangelog({ cwd: root, argv: ['check', '--base', base] })).toEqual({
			exitCode: 0,
			output: 'changelog: 0 fragments, every one readable',
		})
	})

	it('changelog check --base a revision holding other lines in a released section → exit 1', () => {
		const root = packageWith({})
		const base = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
		writeFiles({ root, files: { 'CHANGELOG.md': CHANGELOG_RELEASE_ALTERED } })

		expect(runChangelog({ cwd: root, argv: ['check', '--base', base] })).toEqual({
			exitCode: 1,
			output: `changelog: [0.7.0] differs from ${base.slice(0, SHORT_SHA_LENGTH)}: 1 line added (a released section stays as released: restore it, and write new entries under [Unreleased] or in changes/<lot>.md)`,
		})
	})

	it('changelog check --base after CHANGELOG.md is deleted → exit 1, each released section named removed', () => {
		const root = packageWith({})
		const base = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
		git({ root, args: ['rm', '-q', 'CHANGELOG.md'] })

		expect(runChangelog({ cwd: root, argv: ['check', '--base', base] })).toEqual({
			exitCode: 1,
			output: `changelog: [0.7.0] removed from ${base.slice(0, SHORT_SHA_LENGTH)}'s release (restore it)`,
		})
	})

	it('changelog check --base an unknown revision → exit 2 naming it', () => {
		const root = packageWith({})

		expect(
			runChangelog({
				cwd: root,
				argv: ['check', '--base', 'no-such-revision'],
			}),
		).toEqual({
			exitCode: 2,
			output: 'changelog: --base no-such-revision names no commit of this repository',
		})
	})

	it.each([
		{ label: 'no verb', argv: [] },
		{ label: 'release without a version', argv: ['release'] },
		{
			label: 'release with a version that is no x.y.z',
			argv: ['release', 'next'],
		},
		{
			label: 'a date that is no YYYY-MM-DD',
			argv: ['release', '0.8.0', '--date', '16/11/2026'],
		},
	])('$label → usage error, exit 2', ({ argv }) => {
		expect(runChangelog({ cwd: packageWith({}), argv }).exitCode).toBe(2)
	})

	it.each<{ label: string; files: Record<string, string>; counted: string }>([
		{
			label: 'two fragments and a no-entry note',
			files: {
				'changes/a.md': '### Added\n\n- a.\n',
				'changes/b.md': '### Fixed\n\n- b.\n',
				'changes/c.none.md': 'a wording fix\n',
			},
			counted: '2 fragments, 1 no-entry note',
		},
		{
			label: 'a fragment and two no-entry notes',
			files: {
				'changes/a.md': '### Added\n\n- a.\n',
				'changes/b.none.md': 'a wording fix\n',
				'changes/c.none.md': 'another fix\n',
			},
			counted: '1 fragment, 2 no-entry notes',
		},
		{
			label: 'a no-entry note alone',
			files: { 'changes/b.none.md': 'a wording fix\n' },
			counted: '1 no-entry note',
		},
	])('release with $label → the line counts both, every file deleted', ({ files, counted }) => {
		const root = packageWith(files)

		const result = runChangelog({ cwd: root, argv: RELEASE_ARGV })

		expect(result).toEqual({
			exitCode: 0,
			output: `changelog: 0.8.0 - 2026-11-16 written in CHANGELOG.md, ${counted} folded and deleted`,
		})
		for (const file of Object.keys(files)) expect(existsSync(join(root, file))).toBe(false)
	})

	it('release with a no-entry note alone → a fold: the bare version heading is written', () => {
		const root = packageWith({ 'changes/b.none.md': 'a wording fix\n' })

		runChangelog({ cwd: root, argv: RELEASE_ARGV })

		expect(readFileSync(join(root, 'CHANGELOG.md'), 'utf8')).toBe(
			'# Changelog\n\n## [Unreleased]\n\n## [0.8.0] - 2026-11-16\n\n## [0.7.0] - 2026-11-14\n\n### Added\n\n- old.\n',
		)
	})

	it('check with a fragment and a no-entry note → the line still counts fragments only', () => {
		const root = packageWith({
			'changes/a.md': '### Added\n\n- a.\n',
			'changes/b.none.md': 'a wording fix\n',
		})

		expect(runChangelog({ cwd: root, argv: ['check'] })).toEqual({
			exitCode: 0,
			output: 'changelog: 1 fragment, every one readable',
		})
	})

	it('release 0.8.0 when CHANGELOG.md holds it as its newest section and main lacks it, a new fragment → folded again, the fragment deleted, one line says so', () => {
		const root = featurePackage({
			branchChangelog: CHANGELOG_REFOLDABLE,
			fragments: { 'changes/a.md': '### Added\n\n- a.\n' },
		})

		expect(runChangelog({ cwd: root, argv: RELEASE_ARGV })).toEqual({
			exitCode: 0,
			output:
				'changelog: 0.8.0 - 2026-11-16 folded again in CHANGELOG.md, 1 fragment added and deleted',
		})
		expect(readFileSync(join(root, 'CHANGELOG.md'), 'utf8')).toBe(CHANGELOG_REFOLDED)
		expect(existsSync(join(root, 'changes/a.md'))).toBe(false)
	})

	it('a refold with a fragment and a no-entry note → the line counts both', () => {
		const root = featurePackage({
			branchChangelog: CHANGELOG_REFOLDABLE,
			fragments: {
				'changes/a.md': '### Added\n\n- a.\n',
				'changes/b.none.md': 'a wording fix\n',
			},
		})

		expect(runChangelog({ cwd: root, argv: RELEASE_ARGV }).output).toBe(
			'changelog: 0.8.0 - 2026-11-16 folded again in CHANGELOG.md, 1 fragment, 1 no-entry note added and deleted',
		)
	})

	it('a refold adding a breaking item → the line, then one saying the summary was kept', () => {
		const root = featurePackage({
			branchChangelog: CHANGELOG_REFOLDABLE,
			fragments: { 'changes/a.md': '### Added\n\n- **Breaking:** a.\n' },
		})

		expect(runChangelog({ cwd: root, argv: RELEASE_ARGV })).toEqual({
			exitCode: 0,
			output:
				'changelog: 0.8.0 - 2026-11-16 folded again in CHANGELOG.md, 1 fragment added and deleted\nchangelog: a breaking entry joined [0.8.0]: its summary was kept as written, check it still reads true',
		})
	})

	it('a refold adding an entry that says it shipped already → no breaking line', () => {
		const root = featurePackage({
			branchChangelog: CHANGELOG_REFOLDABLE,
			fragments: {
				'changes/a.md':
					'### Added\n\n- **Already shipped in 0.7.0, missing from its notes: a thing.**\n  - the `thing` returns `{ reports: true }`.\n',
			},
		})

		expect(runChangelog({ cwd: root, argv: RELEASE_ARGV })).toEqual({
			exitCode: 0,
			output:
				'changelog: 0.8.0 - 2026-11-16 folded again in CHANGELOG.md, 1 fragment added and deleted',
		})
	})

	it('a first fold adding a breaking item → the released line only', () => {
		const root = packageWith({ 'changes/a.md': '### Added\n\n- **Breaking:** a.\n' })

		expect(runChangelog({ cwd: root, argv: RELEASE_ARGV })).toEqual({
			exitCode: 0,
			output:
				'changelog: 0.8.0 - 2026-11-16 written in CHANGELOG.md, 1 fragment folded and deleted',
		})
	})

	it('a refold whose breaking item comes from the Unreleased part → the line, then the summary-kept one', () => {
		const root = featurePackage({
			branchChangelog: CHANGELOG_UNRELEASED_BREAKING,
			fragments: { 'changes/a.md': '### Added\n\n- a.\n' },
		})

		expect(runChangelog({ cwd: root, argv: RELEASE_ARGV })).toEqual({
			exitCode: 0,
			output:
				'changelog: 0.8.0 - 2026-11-16 folded again in CHANGELOG.md, 1 fragment added and deleted\nchangelog: a breaking entry joined [0.8.0]: its summary was kept as written, check it still reads true',
		})
	})

	it('a refold whose existing section already holds a breaking item, nothing breaking added → the line only', () => {
		const root = featurePackage({
			branchChangelog: CHANGELOG_EXISTING_BREAKING,
			fragments: { 'changes/a.md': '### Added\n\n- a.\n' },
		})

		expect(runChangelog({ cwd: root, argv: RELEASE_ARGV })).toEqual({
			exitCode: 0,
			output:
				'changelog: 0.8.0 - 2026-11-16 folded again in CHANGELOG.md, 1 fragment added and deleted',
		})
	})

	it("a refold whose fragment holds a Breaking: line inside a fenced code block → no breaking line, only an item's first line counts", () => {
		const root = featurePackage({
			branchChangelog: CHANGELOG_REFOLDABLE,
			fragments: {
				'changes/a.md': '### Added\n\n- a.\n\n```\n- Breaking: not an entry\n```\n',
			},
		})

		expect(runChangelog({ cwd: root, argv: RELEASE_ARGV })).toEqual({
			exitCode: 0,
			output:
				'changelog: 0.8.0 - 2026-11-16 folded again in CHANGELOG.md, 1 fragment added and deleted',
		})
	})

	it('check without --base after a refold is committed → exit 0', () => {
		const root = featurePackage({
			branchChangelog: CHANGELOG_REFOLDABLE,
			fragments: { 'changes/a.md': '### Added\n\n- a.\n' },
		})
		runChangelog({ cwd: root, argv: RELEASE_ARGV })
		git({ root, args: ['add', '-A'] })
		git({ root, args: ['commit', '-q', '-m', 'feat: fold again'] })

		expect(runChangelog({ cwd: root, argv: ['check'] })).toEqual({
			exitCode: 0,
			output: 'changelog: 0 fragments, every one readable',
		})
	})

	it('release 0.8.0 when the base branch holds [0.8.0] → exit 1, released on main, nothing written', () => {
		const root = createScratchRepository({
			'CHANGELOG.md': CHANGELOG_REFOLDABLE,
			'changes/a.md': '### Added\n\n- a.\n',
		})

		expect(runChangelog({ cwd: root, argv: RELEASE_ARGV })).toEqual({
			exitCode: 1,
			output: 'changelog: 0.8.0 is released on main: release the next version',
		})
		expect(readFileSync(join(root, 'CHANGELOG.md'), 'utf8')).toBe(CHANGELOG_REFOLDABLE)
		expect(existsSync(join(root, 'changes/a.md'))).toBe(true)
	})

	it('release 0.8.0 when CHANGELOG.md holds it and no base branch exists → exit 1 naming the fix, nothing written', () => {
		const root = createScratchRepository({
			'CHANGELOG.md': CHANGELOG_REFOLDABLE,
			'changes/a.md': '### Added\n\n- a.\n',
		})
		git({ root, args: ['branch', '-m', 'main', 'work'] })

		expect(runChangelog({ cwd: root, argv: RELEASE_ARGV })).toEqual({
			exitCode: 1,
			output:
				'changelog: CHANGELOG.md holds [0.8.0] and no base branch tells whether it is released: fetch origin or set dialecte.baseBranch in package.json, then run again',
		})
		expect(readFileSync(join(root, 'CHANGELOG.md'), 'utf8')).toBe(CHANGELOG_REFOLDABLE)
		expect(existsSync(join(root, 'changes/a.md'))).toBe(true)
	})

	it('release 0.8.0 when CHANGELOG.md is a directory on the base branch → exit 1, the base could not be read, nothing written', () => {
		const root = createScratchRepository({ 'CHANGELOG.md/x': 'x\n' })
		git({ root, args: ['checkout', '-q', '-b', 'feature'] })
		git({ root, args: ['rm', '-q', '-r', 'CHANGELOG.md'] })
		writeFiles({ root, files: { 'CHANGELOG.md': CHANGELOG_REFOLDABLE } })
		git({ root, args: ['add', '-A'] })
		git({ root, args: ['commit', '-q', '-m', 'feat: the release section'] })
		writeFiles({ root, files: { 'changes/a.md': '### Added\n\n- a.\n' } })

		expect(runChangelog({ cwd: root, argv: RELEASE_ARGV })).toEqual({
			exitCode: 1,
			output:
				'changelog: CHANGELOG.md on main could not be read (it is a tree, not a file): fetch origin or check the repository, then run again',
		})
		expect(readFileSync(join(root, 'CHANGELOG.md'), 'utf8')).toBe(CHANGELOG_REFOLDABLE)
		expect(existsSync(join(root, 'changes/a.md'))).toBe(true)
	})

	it('release 0.8.0 when the base branch holds no CHANGELOG.md → the refold goes ahead', () => {
		const root = createScratchRepository({})
		git({ root, args: ['checkout', '-q', '-b', 'feature'] })
		writeFiles({ root, files: { 'CHANGELOG.md': CHANGELOG_REFOLDABLE } })
		git({ root, args: ['add', '-A'] })
		git({ root, args: ['commit', '-q', '-m', 'feat: the release section'] })
		writeFiles({ root, files: { 'changes/a.md': '### Added\n\n- a.\n' } })

		expect(runChangelog({ cwd: root, argv: RELEASE_ARGV })).toEqual({
			exitCode: 0,
			output:
				'changelog: 0.8.0 - 2026-11-16 folded again in CHANGELOG.md, 1 fragment added and deleted',
		})
		expect(readFileSync(join(root, 'CHANGELOG.md'), 'utf8')).toBe(CHANGELOG_REFOLDED)
		expect(existsSync(join(root, 'changes/a.md'))).toBe(false)
	})

	it('release with nothing to release → exit 1 naming the three ways to write something', () => {
		expect(runChangelog({ cwd: packageWith({}), argv: RELEASE_ARGV })).toEqual({
			exitCode: 1,
			output:
				'changelog: nothing to release: no fragment, no no-entry note and no Unreleased entry: write changes/<lot>.md, a no-entry note changes/<lot>.none.md or an Unreleased entry, then run again',
		})
	})

	it('release 0.8.0 when CHANGELOG.md holds it under a newer section, main lacking both → exit 1 naming the newest, nothing written', () => {
		const root = featurePackage({
			branchChangelog: CHANGELOG_NEWER_SECTION,
			fragments: { 'changes/a.md': '### Added\n\n- a.\n' },
		})

		expect(runChangelog({ cwd: root, argv: RELEASE_ARGV })).toEqual({
			exitCode: 1,
			output:
				'changelog: [0.8.0] is not the newest section of CHANGELOG.md ([0.9.0] is): release a version newer than 0.9.0',
		})
		expect(readFileSync(join(root, 'CHANGELOG.md'), 'utf8')).toBe(CHANGELOG_NEWER_SECTION)
	})

	it('release 0.8.0 when it holds every entry already → exit 1, nothing written', () => {
		const root = featurePackage({
			branchChangelog: CHANGELOG_REFOLDABLE,
			fragments: {},
		})

		expect(runChangelog({ cwd: root, argv: RELEASE_ARGV })).toEqual({
			exitCode: 1,
			output:
				'changelog: [0.8.0] holds every entry already: no fragment, no no-entry note and no Unreleased entry to fold again',
		})
		expect(readFileSync(join(root, 'CHANGELOG.md'), 'utf8')).toBe(CHANGELOG_REFOLDABLE)
	})

	it('release 0.8.0 when its section reads with one reordered problem → exit 1, the single fix', () => {
		const root = featurePackage({
			branchChangelog: CHANGELOG_UNREADABLE_SECTION,
			fragments: { 'changes/a.md': '### Added\n\n- a.\n' },
		})

		expect(runChangelog({ cwd: root, argv: RELEASE_ARGV })).toEqual({
			exitCode: 1,
			output:
				'changelog: [0.8.0] of CHANGELOG.md does not read, fix it by hand: section Added: joining its blocks (breaking items first) changes how `<!--` reads; fence that block or indent it less',
		})
		expect(readFileSync(join(root, 'CHANGELOG.md'), 'utf8')).toBe(CHANGELOG_UNREADABLE_SECTION)
	})
})
