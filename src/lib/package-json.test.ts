import { createScratchRepository, git, writeFiles } from '../../test/scratch-repository.ts'
import { versionAtRevision } from './package-json-revision.ts'
import { declaredSpecOf, versionReadsEqual, versionOfText } from './package-json.ts'
import { CLI_PACKAGE } from './skills/cli-invocations.constants.ts'

import { describe, expect, it } from 'vitest'

import type { DeclaredSpec, PackageJson, VersionRead } from './package-json.types.ts'

const NAME = CLI_PACKAGE

describe('declaredSpecOf', () => {
	const ROWS: Array<{ name: string; manifest: PackageJson; declared: DeclaredSpec | undefined }> = [
		{
			name: 'dependencies win over every other field',
			manifest: {
				dependencies: { [NAME]: '^1.0.0' },
				devDependencies: { [NAME]: '^2.0.0' },
				optionalDependencies: { [NAME]: '^3.0.0' },
				peerDependencies: { [NAME]: '^4.0.0' },
			},
			declared: { field: 'dependencies', spec: '^1.0.0' },
		},
		{
			name: 'devDependencies come before optionalDependencies and peerDependencies',
			manifest: {
				devDependencies: { [NAME]: '^2.0.0' },
				optionalDependencies: { [NAME]: '^3.0.0' },
				peerDependencies: { [NAME]: '^4.0.0' },
			},
			declared: { field: 'devDependencies', spec: '^2.0.0' },
		},
		{
			name: 'optionalDependencies come before peerDependencies',
			manifest: {
				optionalDependencies: { [NAME]: '^3.0.0' },
				peerDependencies: { [NAME]: '^4.0.0' },
			},
			declared: { field: 'optionalDependencies', spec: '^3.0.0' },
		},
		{
			name: 'peerDependencies alone',
			manifest: { peerDependencies: { [NAME]: '^4.0.0' } },
			declared: { field: 'peerDependencies', spec: '^4.0.0' },
		},
		{
			name: 'dependencies without the cli, devDependencies holding it → the field that holds it',
			manifest: {
				dependencies: { other: '^1.0.0' },
				devDependencies: { [NAME]: '^2.0.0' },
			},
			declared: { field: 'devDependencies', spec: '^2.0.0' },
		},
		{
			name: 'a spec that is not a string is no declaration',
			manifest: { devDependencies: { [NAME]: 1 } } as unknown as PackageJson,
			declared: undefined,
		},
		{
			name: 'a null entry falls through to the next field',
			manifest: {
				dependencies: { [NAME]: null },
				devDependencies: { [NAME]: '^1.0.0' },
			} as unknown as PackageJson,
			declared: { field: 'devDependencies', spec: '^1.0.0' },
		},
		{
			name: 'a non-string entry falls through to the next field',
			manifest: {
				dependencies: { [NAME]: 1 },
				peerDependencies: { [NAME]: '^1.0.0' },
			} as unknown as PackageJson,
			declared: { field: 'peerDependencies', spec: '^1.0.0' },
		},
		{
			name: 'another package is no declaration',
			manifest: { dependencies: { other: '^1.0.0' } },
			declared: undefined,
		},
		{ name: 'a manifest with no dependency fields', manifest: {}, declared: undefined },
	]
	for (const row of ROWS)
		it(row.name, () => {
			expect(declaredSpecOf({ manifest: row.manifest, name: NAME })).toEqual(row.declared)
		})
})

describe('versionOfText', () => {
	const ROWS: Array<{ name: string; text: string | undefined; read: VersionRead }> = [
		{
			name: 'a package.json with a version → that version',
			text: '{\n\t"name": "pkg",\n\t"version": "1.2.3"\n}\n',
			read: { version: '1.2.3' },
		},
		{
			name: 'a package.json with no version field → absent',
			text: '{\n\t"name": "pkg"\n}\n',
			read: { absent: true },
		},
		{ name: 'no text → absent', text: undefined, read: { absent: true } },
		{ name: 'an empty text → unreadable', text: '', read: { unreadable: true } },
		{
			name: 'a text that does not parse → unreadable',
			text: '{ "version": ',
			read: { unreadable: true },
		},
		{
			name: 'a version that is a number → unreadable',
			text: '{\n\t"name": "pkg",\n\t"version": 1\n}\n',
			read: { unreadable: true },
		},
		{ name: 'a null parse → unreadable', text: 'null', read: { unreadable: true } },
		{ name: 'a string parse → unreadable', text: '"1.2.3"', read: { unreadable: true } },
		{ name: 'an array parse → unreadable', text: '["1.2.3"]', read: { unreadable: true } },
	]
	for (const row of ROWS)
		it(row.name, () => {
			expect(versionOfText({ text: row.text })).toEqual(row.read)
		})
})

describe('versionAtRevision', () => {
	const PACKAGE_AT_1 = '{\n\t"name": "pkg",\n\t"version": "1.0.0"\n}\n'
	const PACKAGE_AT_2 = '{\n\t"name": "pkg",\n\t"version": "2.0.0"\n}\n'
	const PACKAGE_AT_3 = '{\n\t"name": "pkg",\n\t"version": "3.0.0"\n}\n'

	it('a commit holding the package → its version, HEAD and the sha alike', () => {
		const root = createScratchRepository({ 'package.json': PACKAGE_AT_1 })
		const sha = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
		writeFiles({ root, files: { 'package.json': PACKAGE_AT_2 } })
		git({ root, args: ['commit', '-qam', 'chore: bump'] })

		expect([
			versionAtRevision({ root, revision: sha }),
			versionAtRevision({ root, revision: 'HEAD' }),
		]).toEqual([{ version: '1.0.0' }, { version: '2.0.0' }])
	})

	it('a tree id from write-tree → the version the index holds, not the disk', () => {
		const root = createScratchRepository({ 'package.json': PACKAGE_AT_1 })
		writeFiles({ root, files: { 'package.json': PACKAGE_AT_2 } })
		git({ root, args: ['add', 'package.json'] })
		const tree = git({ root, args: ['write-tree'] }).trim()
		writeFiles({ root, files: { 'package.json': PACKAGE_AT_1 } })

		expect(versionAtRevision({ root, revision: tree })).toEqual({ version: '2.0.0' })
	})

	it('a package in a sub-folder → the version of its own package.json, not the repository root one, at a commit and at a tree', () => {
		const repository = createScratchRepository({
			'package.json': PACKAGE_AT_1,
			'pkg/package.json': PACKAGE_AT_2,
		})
		writeFiles({ root: repository, files: { 'pkg/package.json': PACKAGE_AT_3 } })
		git({ root: repository, args: ['add', 'pkg/package.json'] })
		const tree = git({ root: repository, args: ['write-tree'] }).trim()
		const root = `${repository}/pkg`

		expect([
			versionAtRevision({ root, revision: 'HEAD' }),
			versionAtRevision({ root, revision: tree }),
		]).toEqual([{ version: '2.0.0' }, { version: '3.0.0' }])
	})

	it('a sub-folder package with no package.json of its own while the repository root holds one → absent', () => {
		const repository = createScratchRepository({
			'package.json': PACKAGE_AT_1,
			'pkg/x.txt': 'x\n',
		})

		expect(versionAtRevision({ root: `${repository}/pkg`, revision: 'HEAD' })).toEqual({
			absent: true,
		})
	})

	it('a revision holding no package.json → absent', () => {
		const root = createScratchRepository()

		expect(versionAtRevision({ root, revision: 'HEAD' })).toEqual({ absent: true })
	})

	it('a revision git does not know → absent', () => {
		const root = createScratchRepository({ 'package.json': PACKAGE_AT_1 })

		expect(versionAtRevision({ root, revision: 'no-such-revision' })).toEqual({ absent: true })
	})

	it('a package.json that does not parse at the revision → unreadable', () => {
		const root = createScratchRepository({ 'package.json': '{ "version": ' })

		expect(versionAtRevision({ root, revision: 'HEAD' })).toEqual({ unreadable: true })
	})
})

describe('versionReadsEqual', () => {
	const ROWS: Array<{ name: string; left: VersionRead; right: VersionRead; same: boolean }> = [
		{
			name: 'the same version',
			left: { version: '1.0.0' },
			right: { version: '1.0.0' },
			same: true,
		},
		{ name: 'two versions', left: { version: '1.0.0' }, right: { version: '1.1.0' }, same: false },
		{
			name: 'a version and absent',
			left: { version: '1.0.0' },
			right: { absent: true },
			same: false,
		},
		{
			name: 'absent and a version',
			left: { absent: true },
			right: { version: '1.0.0' },
			same: false,
		},
		{
			name: 'a version and unreadable',
			left: { version: '1.0.0' },
			right: { unreadable: true },
			same: false,
		},
		{
			name: 'unreadable and a version',
			left: { unreadable: true },
			right: { version: '1.0.0' },
			same: false,
		},
		{ name: 'absent and absent', left: { absent: true }, right: { absent: true }, same: true },
		{
			name: 'unreadable and unreadable',
			left: { unreadable: true },
			right: { unreadable: true },
			same: true,
		},
		{
			name: 'absent and unreadable',
			left: { absent: true },
			right: { unreadable: true },
			same: true,
		},
		{
			name: 'unreadable and absent',
			left: { unreadable: true },
			right: { absent: true },
			same: true,
		},
	]
	for (const row of ROWS)
		it(`${row.name} → ${row.same ? 'the same' : 'not the same'}`, () => {
			expect(versionReadsEqual({ left: row.left, right: row.right })).toBe(row.same)
		})
})
