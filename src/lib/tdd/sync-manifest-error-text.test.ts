/** A skills sync manifest that is not JSON is told by the kind of its fault, never its text. */
import { presenceOf } from '../../../test/presence.ts'
import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import {
	createBriefTreeLot,
	recordTestWriterEnd,
	snapshotLot,
} from '../../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readTreeOrUnreadable } from '../store/tree-moved.ts'
import { readSyncOutputs } from './tdd-files.ts'
import { refreshTddPart } from './tests-record.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The sync manifest broken in its value, a fake one. */
const BROKEN_MANIFEST = { '.claude/skills/.dialecte-skills.json': '{ "installed": FAKE-VALUE }' }

const TEST_FILE = 'tests/x_test.py'

const NEW_TEST = { [TEST_FILE]: 'def test_one():\n    assert True\n' }

/** A repository holding the broken manifest, with one new test file. */
function repositoryWithBrokenManifest(): string {
	const root = createScratchRepository(BROKEN_MANIFEST)
	// a node:test file: its runner needs no installation, and the scratch repository holds none
	writeFiles({ root, files: { 'new.test.mjs': "import 'node:test'\n" } })
	return root
}

function readOverBrokenManifest(): unknown {
	const root = repositoryWithBrokenManifest()

	return readTreeOrUnreadable({ verb: 'tdd green', read: () => readSyncOutputs(root) })
}

function refreshOverBrokenManifest(): Promise<unknown> {
	const root = repositoryWithBrokenManifest()
	const base = git({ root, args: ['rev-parse', 'HEAD'] }).trim()

	return refreshTddPart({
		folder: temporaryFolder('dialecte-sync-manifest-'),
		root,
		packageJson: {},
		base,
		presence: presenceOf({ root, base }),
		at: '2026-01-01T00:00:00.000Z',
		judged: null,
	})
}

/** A station lot whose broken manifest and new test file came after the last station end: the snapshot reads them. */
function snapshotOverBrokenManifest(): unknown {
	const lot = createBriefTreeLot()
	recordTestWriterEnd({ lot })
	writeFiles({ root: lot.worktree, files: { ...BROKEN_MANIFEST, ...NEW_TEST } })

	return snapshotLot({ lot, round: 1 })
}

describe('a skills sync manifest that is not JSON', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<{ name: string; observe: () => unknown; expected: unknown }>([
		{
			name: 'S1: tdd green reading the tree → unreadable, the kind, repair the setting',
			observe: readOverBrokenManifest,
			expected: {
				unreadable:
					'tdd green: the tree could not be read before the write (JSON syntax error); nothing was recorded; repair the setting it was read from, then run it again',
			},
		},
		{
			name: 'S2: the tdd part of tests.json → not written, the kind',
			observe: refreshOverBrokenManifest,
			expected: '! tests.json not written: JSON syntax error',
		},
		{
			name: 'S3: lot snapshot reading the drift → exit 1, one line naming the verb once, the kind',
			observe: snapshotOverBrokenManifest,
			expected: { exitCode: 1, output: 'lot snapshot: JSON syntax error' },
		},
	])('$name', async ({ observe, expected }) => {
		const observed = await observe()

		expect(observed).toEqual(expected)
	})
})
