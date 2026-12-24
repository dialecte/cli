import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { coreSkill, root, writePackage, writeSkill } from '../../../test/sync-skills-fixtures.ts'
import { discoverSkillSources, readSyncManifest, syncSkills } from './sync-skills.ts'

import { describe, expect, it } from 'vitest'

describe('syncSkills, manifest origin kind', () => {
	it.each(['own', 'installed', 'workspace', 'running'] as const)(
		'sync from a source of kind %s -> the manifest entry records exactly that kind',
		(kind) => {
			const targetFolder = join(root, '.claude/skills')
			const [source] = coreSkill()

			syncSkills({
				sources: [{ ...source, origin: '@dialecte/cli', kind, version: '0.14.0' }],
				targetFolders: [targetFolder],
				mode: 'copy',
			})

			expect(JSON.parse(readFileSync(join(targetFolder, '.dialecte-skills.json'), 'utf8'))).toEqual(
				{
					installed: ['dialecte'],
					versions: { dialecte: { package: '@dialecte/cli', version: '0.14.0', kind } },
				},
			)
		},
	)
})

describe('readSyncManifest, version entries', () => {
	const entry = { package: '@dialecte/cli', version: '0.14.0' }

	it.each([
		['has no kind', entry, undefined],
		['has an unknown kind', { ...entry, kind: 'bogus' }, undefined],
		['has a valid kind', { ...entry, kind: 'workspace' }, { ...entry, kind: 'workspace' }],
	])('a manifest entry that %s -> read as %j', (_title, onDisk, expected) => {
		const folder = join(root, '.claude/skills')
		mkdirSync(folder, { recursive: true })
		writeFileSync(
			join(folder, '.dialecte-skills.json'),
			JSON.stringify({ installed: ['dialecte'], vendor: 'claude', versions: { dialecte: onDisk } }),
		)

		expect(readSyncManifest(folder)).toEqual({
			installed: ['dialecte'],
			vendor: 'claude',
			versions: expected ? { dialecte: expected } : {},
		})
	})
})

describe('discoverSkillSources, versions', () => {
	it('an installed dependency → its skills carry the version of its package.json', () => {
		writePackage({ folder: root, json: { dependencies: { '@dialecte/core': '1' } } })
		writePackage({ folder: join(root, 'node_modules/@dialecte/core'), json: { version: '0.8.0' } })
		writeSkill({ folder: join(root, 'node_modules/@dialecte/core/skills'), name: 'dialecte' })

		expect(discoverSkillSources({ cwd: root }).sources[0].version).toBe('0.8.0')
	})
})
