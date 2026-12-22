/** `owedFilesOf` and `changedOnlyOwedRun`: the files an open ledger owes, and the changed-only command rewritten for them. */
import { failureRunOf } from '../../../test/tests-record-file.ts'
import {
	OWED_DROPPED_FILES_NOTE,
	OWED_LEFT_OPEN_NOTE,
	OWED_NOT_REWRITABLE_NOTE,
	OWED_UNKNOWN_ENTRY_NOTE,
} from './owed-keys.constants.ts'
import { changedOnlyOwedRun, owedFilesOf, withoutChangedWord } from './owed-keys.ts'

import { describe, expect, it } from 'vitest'

import type { TestFailure } from '../tdd/tests-record.types.ts'

const RUN = { mode: 'fast', head: 'h1', stateHash: 's1', at: '2026-12-01T10:00:00.000Z' } as const

const VITEST = './node_modules/.bin/vitest'

function named(key: string): TestFailure {
	return failureRunOf({ ...RUN, key, cases: [`${key} > a case`] })
}

function nameless(ranFiles: string[]): TestFailure {
	return failureRunOf({ ...RUN, key: null, ranFiles, failed: 1 })
}

function unknown(): TestFailure {
	return failureRunOf({ key: null, unknown: 'tests.json did not read', at: RUN.at })
}

function everyFile(): boolean {
	return true
}

describe('owedFilesOf: the files an open ledger owes', () => {
	it('a named key, a bare file and a nameless entry → their files, sorted and unique', () => {
		expect(
			owedFilesOf({
				failures: [
					nameless(['c.test.ts', 'a.test.ts']),
					named('b.test.ts'),
					named('|node| a.test.ts'),
				],
				hasFile: everyFile,
			}),
		).toEqual({ files: ['a.test.ts', 'b.test.ts', 'c.test.ts'], notes: [], leftOpen: [] })
	})

	it('an empty ledger → nothing owed, no note', () => {
		expect(owedFilesOf({ failures: [], hasFile: everyFile })).toEqual({
			files: [],
			notes: [],
			leftOpen: [],
		})
	})

	it('an unknown entry → no file owed, the unknown-entry note', () => {
		expect(owedFilesOf({ failures: [unknown()], hasFile: everyFile })).toEqual({
			files: [],
			notes: [OWED_UNKNOWN_ENTRY_NOTE],
			leftOpen: [],
		})
	})

	it('a file HEAD does not hold → dropped, named in the dropped-file note', () => {
		expect(
			owedFilesOf({
				failures: [named('|node| gone.test.ts'), named('|node| kept.test.ts')],
				hasFile: (file) => file === 'kept.test.ts',
			}),
		).toEqual({
			files: ['kept.test.ts'],
			notes: [`${OWED_DROPPED_FILES_NOTE}: gone.test.ts`],
			leftOpen: [],
		})
	})
})

describe('owedFilesOf: the projects the step can run', () => {
	it('a key of a project the claim does not take → left open and noted, its file not owed', () => {
		expect(
			owedFilesOf({
				failures: [named('|node| a.test.ts'), named('|web| b.test.ts')],
				hasFile: everyFile,
				claim: ['node'],
			}),
		).toEqual({
			files: ['a.test.ts'],
			notes: [`${OWED_LEFT_OPEN_NOTE}: |web| b.test.ts`],
			leftOpen: ['|web| b.test.ts'],
		})
	})

	it('a project whose name only starts like a claimed one → left open', () => {
		expect(
			owedFilesOf({
				failures: [named('|node-extra| x.test.ts')],
				hasFile: everyFile,
				claim: ['node'],
			}),
		).toMatchObject({ files: [], leftOpen: ['|node-extra| x.test.ts'] })
	})

	it('a claim with a wildcard, in another case → takes the matching project', () => {
		expect(
			owedFilesOf({
				failures: [named('|Unit-Node| a.test.ts')],
				hasFile: everyFile,
				claim: ['unit-*'],
			}),
		).toEqual({ files: ['a.test.ts'], notes: [], leftOpen: [] })
	})

	it('a claim naming the parent of a browser instance → takes the instance key', () => {
		expect(
			owedFilesOf({
				failures: [named('|browser-all (chromium)| a.test.ts')],
				hasFile: everyFile,
				claim: ['browser-all'],
			}),
		).toEqual({ files: ['a.test.ts'], notes: [], leftOpen: [] })
	})

	it('a claim excluding a project by negation → leaves that key open', () => {
		expect(
			owedFilesOf({
				failures: [named('|web| b.test.ts')],
				hasFile: everyFile,
				claim: ['node', '!web'],
			}),
		).toMatchObject({ files: [], leftOpen: ['|web| b.test.ts'] })
	})

	it('a bare file key under a claim → owed, a bare file names no project', () => {
		expect(
			owedFilesOf({ failures: [named('b.test.ts')], hasFile: everyFile, claim: ['node'] }),
		).toEqual({ files: ['b.test.ts'], notes: [], leftOpen: [] })
	})

	it('a nameless entry whose ran keys name a project the claim does not take → that key left open', () => {
		expect(
			owedFilesOf({
				failures: [nameless(['|node| a.test.ts', '|web| b.test.ts'])],
				hasFile: everyFile,
				claim: ['node'],
			}),
		).toMatchObject({ files: ['a.test.ts'], leftOpen: ['|web| b.test.ts'] })
	})
})

describe('withoutChangedWord: the command without its bare --changed word', () => {
	it('a bare --changed in the middle → removed, the other words kept in order', () => {
		expect(withoutChangedWord({ run: `${VITEST} run --changed --project node` })).toEqual({
			run: `${VITEST} run --project node`,
		})
	})

	it('a --changed at the end of the command → removed the same way', () => {
		expect(withoutChangedWord({ run: `${VITEST} run --changed` })).toEqual({
			run: `${VITEST} run`,
		})
	})

	it('--changed=<ref> → not rewritten, the note', () => {
		expect(withoutChangedWord({ run: `${VITEST} run --changed=origin/main` })).toEqual({
			note: OWED_NOT_REWRITABLE_NOTE,
		})
	})

	it('--changed <ref> → not rewritten, the note', () => {
		expect(withoutChangedWord({ run: `${VITEST} run --changed origin/main` })).toEqual({
			note: OWED_NOT_REWRITABLE_NOTE,
		})
	})

	it('an && chain → not rewritten, the note', () => {
		expect(withoutChangedWord({ run: `npm run check && ${VITEST} run --changed` })).toEqual({
			note: OWED_NOT_REWRITABLE_NOTE,
		})
	})

	it('an npm script step holding a bare --changed → not rewritten, the note', () => {
		expect(withoutChangedWord({ run: 'npm run test -- --changed' })).toEqual({
			note: OWED_NOT_REWRITABLE_NOTE,
		})
	})
})

describe('withoutChangedWord: a launcher before vitest', () => {
	it('npx vitest run --changed → rewritten, the launcher kept', () => {
		expect(withoutChangedWord({ run: 'npx vitest run --changed' })).toEqual({
			run: 'npx vitest run',
		})
	})

	it('sh ./vitest run --changed → rewritten, the launcher kept', () => {
		expect(withoutChangedWord({ run: 'sh ./vitest run --changed' })).toEqual({
			run: 'sh ./vitest run',
		})
	})
})

describe('changedOnlyOwedRun: the owed files appended to the command without --changed', () => {
	it('the quoted files, then the reporter and no-test flags → appended', () => {
		expect(
			changedOnlyOwedRun({
				run: `${VITEST} run --project node`,
				files: ['src/a.test.ts', 'src/b c.test.ts'],
			}),
		).toEqual({
			run: `${VITEST} run --project node 'src/a.test.ts' 'src/b c.test.ts' --reporter=default --passWithNoTests`,
		})
	})
})
