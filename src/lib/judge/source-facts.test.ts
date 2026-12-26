/**
 * The facts of a cli's sources: HEAD, and whether anything under `src/` or in `tsup.config.ts` is not committed. A
 * source run reads them once, at the door, so a long run keeps naming the commit it started on.
 */
import { join } from 'node:path'

import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { createSelfJudgeWorkspace } from '../../../test/self-judge-workspace.ts'
import { floorRefusalResultOf } from '../cli-floor/cli-floor.ts'
import { runningJudge } from './running-judge.ts'
import { sourceFactsOf } from './source-facts.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { SourceFacts } from './judge.types.ts'

vi.mock('./source-facts.ts', async function spiedSourceFacts(importOriginal) {
	const actual = await importOriginal<typeof import('./source-facts.ts')>()
	return { sourceFactsOf: vi.fn(actual.sourceFactsOf) }
})

/** A repository holding a source file, the build config and a document. */
function packageRepository(): string {
	return createScratchRepository({
		'src/cli.ts': 'export {}\n',
		'tsup.config.ts': 'export default {}\n',
		'doc/guide.md': 'guide\n',
	})
}

function headOf(root: string): string {
	return git({ root, args: ['rev-parse', 'HEAD'] }).trim()
}

function untouched(): string {
	return packageRepository()
}

function editedSource(): string {
	const root = packageRepository()
	writeFiles({ root, files: { 'src/cli.ts': 'export const edited = 1\n' } })
	return root
}

function untrackedSource(): string {
	const root = packageRepository()
	writeFiles({ root, files: { 'src/added.ts': 'export {}\n' } })
	return root
}

function editedBuildConfig(): string {
	const root = packageRepository()
	writeFiles({ root, files: { 'tsup.config.ts': 'export default { watch: false }\n' } })
	return root
}

function editedDocument(): string {
	const root = packageRepository()
	writeFiles({ root, files: { 'doc/guide.md': 'edited\n' } })
	return root
}

function noRepository(): string {
	const root = temporaryFolder('dialecte-no-git-')
	writeFiles({ root, files: { 'src/cli.ts': 'export {}\n' } })
	return root
}

function cleanAtHead(root: string): SourceFacts {
	return { commit: headOf(root), dirty: false }
}

function dirtyAtHead(root: string): SourceFacts {
	return { commit: headOf(root), dirty: true }
}

function unknown(): SourceFacts {
	return { commit: null, dirty: true }
}

describe('sourceFactsOf', () => {
	afterEach(function restoreEnvironment() {
		vi.unstubAllEnvs()
	})

	const ROWS = [
		{ name: 'S3 a clean checkout -> HEAD, clean', arrange: untouched, expected: cleanAtHead },
		{ name: 'S3 an edit in src/ -> dirty', arrange: editedSource, expected: dirtyAtHead },
		{
			name: 'S3 an untracked file in src/ -> dirty',
			arrange: untrackedSource,
			expected: dirtyAtHead,
		},
		{
			name: 'S3 an edit in tsup.config.ts -> dirty',
			arrange: editedBuildConfig,
			expected: dirtyAtHead,
		},
		{ name: 'S3 an edit in doc/ -> clean', arrange: editedDocument, expected: cleanAtHead },
		{ name: 'S3 no git -> commit null, dirty', arrange: noRepository, expected: unknown },
	]

	it.each(ROWS)('$name', ({ arrange, expected }) => {
		const root = arrange()

		expect(sourceFactsOf({ root })).toEqual(expected(root))
	})

	it('S4 GIT_DIR and GIT_INDEX_FILE naming another repository -> the facts of the folder asked', () => {
		const root = packageRepository()
		const other = createScratchRepository({ 'src/other.ts': 'export {}\n' })
		writeFiles({ root: other, files: { 'src/other.ts': 'export const edited = 1\n' } })
		const expected = cleanAtHead(root)
		vi.stubEnv('GIT_DIR', join(other, '.git'))
		vi.stubEnv('GIT_INDEX_FILE', join(other, '.git', 'index'))

		expect(sourceFactsOf({ root })).toEqual(expected)
	})
})

describe('runningJudge: a source run', () => {
	it('T7 the checkout moves to B after the door read A -> the judge names A', () => {
		const workspace = createSelfJudgeWorkspace()
		const atDoor = 'a'.repeat(40)
		vi.mocked(sourceFactsOf).mockReturnValue({ commit: atDoor, dirty: false })
		floorRefusalResultOf({
			cwd: workspace.unrelated,
			argv: ['status'],
			command: 'tdd',
			invokedPath: join(workspace.main, 'src', 'cli.ts'),
		})
		vi.mocked(sourceFactsOf).mockReturnValue({ commit: 'b'.repeat(40), dirty: false })

		expect(runningJudge()).toEqual({ version: 1, commit: atDoor, dirty: false, from: 'source' })
	})
})
