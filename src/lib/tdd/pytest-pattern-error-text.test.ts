import { presenceOf } from '../../../test/presence.ts'
/** A pytest pattern that does not compile is told by the kind of its fault, never its text. */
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
import { isPytestTestFile } from './pytest-test-file.ts'
import { refreshTddPart } from './tests-record.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A range written backwards, its text a fake one: the pattern compiles to no regular expression. */
const BROKEN_CONFIG = '[pytest]\npython_files = [z-a]FAKE-VALUE_*.py\n'

const TEST_FILE = 'tests/x_test.py'

/** A repository holding the broken pattern, with one new test file. */
function repositoryWithBrokenPattern(): string {
	const root = createScratchRepository({ 'pytest.ini': BROKEN_CONFIG })
	writeFiles({ root, files: { [TEST_FILE]: 'def test_one():\n    assert True\n' } })
	return root
}

function readOverBrokenPattern(): unknown {
	const root = repositoryWithBrokenPattern()

	return readTreeOrUnreadable({
		verb: 'tdd green',
		read: () => isPytestTestFile({ root, file: TEST_FILE }),
	})
}

function refreshOverBrokenPattern(): Promise<unknown> {
	const root = repositoryWithBrokenPattern()
	const base = git({ root, args: ['rev-parse', 'HEAD'] }).trim()

	return refreshTddPart({
		folder: temporaryFolder('dialecte-pytest-pattern-'),
		root,
		packageJson: {},
		base,
		presence: presenceOf({ root, base }),
		at: '2026-01-01T00:00:00.000Z',
		judged: null,
	})
}

/** A station lot whose broken pattern and new test file came after the last station end: the snapshot reads them. */
function snapshotOverBrokenPattern(): unknown {
	const lot = createBriefTreeLot()
	recordTestWriterEnd({ lot })
	writeFiles({
		root: lot.worktree,
		files: { 'pytest.ini': BROKEN_CONFIG, [TEST_FILE]: 'def test_one():\n    assert True\n' },
	})

	return snapshotLot({ lot, round: 1 })
}

describe('a pytest pattern that does not compile', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<{ name: string; observe: () => unknown; expected: unknown }>([
		{
			name: 'Y1: tdd green reading the tree → unreadable, the kind, repair the setting',
			observe: readOverBrokenPattern,
			expected: {
				unreadable:
					'tdd green: the tree could not be read before the write (not a valid regular expression); nothing was recorded; repair the setting it was read from, then run it again',
			},
		},
		{
			name: 'Y2: the tdd part of tests.json → not written, the kind',
			observe: refreshOverBrokenPattern,
			expected: '! tests.json not written: not a valid regular expression',
		},
		{
			name: 'Y3: lot snapshot reading the drift → exit 1, one line naming the verb once, the kind',
			observe: snapshotOverBrokenPattern,
			expected: { exitCode: 1, output: 'lot snapshot: not a valid regular expression' },
		},
	])('$name', async ({ observe, expected }) => {
		const observed = await observe()

		expect(observed).toEqual(expected)
	})
})
