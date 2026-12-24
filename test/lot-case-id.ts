/**
 * What the lot case-id rows (design CID-1 step 3) read back after a verb: the refusal line of an unknown id, what a
 * verb may have written, the cases a lot file and a store file hold; and the test-writer start `lot revised` needs.
 */
import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { runLot } from '../src/commands/lot.ts'
import { fillMessage } from '../src/lib/knowledge/standard/fill-message.ts'
import { shellWord } from '../src/lib/shell-quote.ts'
import { STORE_FILES } from '../src/lib/store/store.constants.ts'
import { CASE_ID_NEAREST, CASE_ID_UNKNOWN } from '../src/lib/tdd/case-id.constants.ts'
import { LOT_FILE } from '../src/lib/worktree/worktree.constants.ts'
import { TEST_WRITER_START } from './lot-case-id.constants.ts'

import type { RebuiltLot } from './carry-tdd-workspace.types.ts'

/** The refusal line of a written id naming no known case, the nearest whole ids in order. */
export function unknownLineOf(params: { written: string; nearest: string[] }): string {
	return fillMessage({
		template: CASE_ID_UNKNOWN,
		values: {
			written: shellWord(params.written),
			nearest: fillMessage({
				template: CASE_ID_NEAREST,
				values: { ids: params.nearest.map(shellWord).join(', ') },
			}),
		},
	})
}

/** What a verb may write: the worktree's lot file and the lot store's accept, revision and retirement lines. */
export function writtenOf(lot: RebuiltLot): Record<string, string | undefined> {
	const paths = {
		lotFile: join(lot.worktree, LOT_FILE),
		accepts: join(lot.lotFolder, STORE_FILES.accepts),
		revisions: join(lot.lotFolder, STORE_FILES.revisions),
		retirements: join(lot.lotFolder, STORE_FILES.retirements),
	}
	return Object.fromEntries(
		Object.entries(paths).map(([key, path]) => [
			key,
			existsSync(path) ? readFileSync(path, 'utf8') : undefined,
		]),
	)
}

/** The `case` (or `entry`) of each line of a lot store file. */
export function storeCasesOf(params: {
	lot: RebuiltLot
	file: string
	key: 'case' | 'entry'
}): unknown[] {
	const path = join(params.lot.lotFolder, params.file)
	if (!existsSync(path)) return []
	return readFileSync(path, 'utf8')
		.split('\n')
		.filter((line) => line.trim() !== '')
		.map((line) => (JSON.parse(line) as Record<string, unknown>)[params.key])
}

/** One list of the worktree's lot file as written; none when the file or the list is absent. */
export function declaredListOf(params: {
	lot: RebuiltLot
	list: 'accept' | 'revised' | 'moved'
}): unknown[] {
	const path = join(params.lot.worktree, LOT_FILE)
	if (!existsSync(path)) return []
	const entries = (JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>)[params.list]
	return Array.isArray(entries) ? entries : []
}

/** The cases of the `accept` or `revised` list of the worktree's lot file. */
export function declaredCasesOf(params: {
	lot: RebuiltLot
	list: 'accept' | 'revised'
}): unknown[] {
	return declaredListOf(params).map((entry) => (entry as { case?: unknown }).case)
}

/** `lot station <lot> start test-writer --step 1` (the walk's first step) in the lot's worktree; its exit code. */
export function startTestWriter(lot: RebuiltLot): number {
	return runLot({
		cwd: lot.worktree,
		argv: ['station', basename(lot.lotFolder), 'start', 'test-writer', '--step', '1'],
		now: TEST_WRITER_START,
	}).exitCode
}
