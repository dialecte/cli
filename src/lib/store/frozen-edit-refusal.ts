import { join } from 'node:path'

import { readEvents } from '../events/read-events.ts'
import { readGit } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readPackageJson } from '../package-json.ts'
import { fileFreezeOf } from '../tdd/file-freeze.ts'
import { hashTestCode, hashText, isPackageTestCode, readLedger } from '../tdd/tdd-files.ts'
import { REVISING_STATION } from '../tdd/tdd.constants.ts'
import { FROZEN_EDIT_LINES } from './frozen-edit-refusal.constants.ts'
import { openEditStart } from './running-edit-refusal.ts'
import { driftedFromEnd } from './station-kind-refusal.ts'
import { STORE_FILES } from './store.constants.ts'

import type { TddLedger } from '../tdd/tdd.types.ts'
import type { FrozenEditFile, FrozenEditParams } from './frozen-edit-refusal.types.ts'

/**
 * The refusal lines while a test-code file differs from the freeze the lot's ledger held at the last station end, read
 * as of that end (a later red never erases the edit); undefined when none, when a test-writer is running, or when any
 * of it is unknown (unknown never refuses). It does not reuse `runningEditRefusal`: that one refuses on the open edit
 * station itself, this one reads the ends and the ledger, and only spares a running test-writer.
 */
export function frozenEditRefusal(params: FrozenEditParams): string[] | undefined {
	const { input, lotFolder, verb } = params
	const { worktree } = input.identity
	if (worktree === null) return undefined
	try {
		// a test-writer's own end closes its start, and a station that ends while a test-writer edits is not blamed for its work
		if (openEditStart({ lotFolder, input })?.station === REVISING_STATION) return undefined
		const ends = readEvents({ file: join(lotFolder, STORE_FILES.events) }).events.filter(
			(event) => event.kind === 'station.end',
		)
		const anchor = ends[ends.length - 1]
		if (
			anchor === undefined ||
			typeof anchor.stateTree !== 'string' ||
			!Number.isInteger(anchor.ledgerEntries) ||
			(anchor.ledgerEntries as number) < 0
		)
			return undefined
		const tree = anchor.stateTree
		const count = anchor.ledgerEntries as number
		// no entry at the end: every file reads never, nothing can be listed
		if (count === 0) return undefined
		readGit({ root: worktree, args: ['cat-file', '-e', `${tree}^{tree}`] })
		const ledger = readLedger(worktree)
		if ('failure' in ledger || ledger.entries.length < count) return undefined
		// another ledger (a reset one that grew past the count): the prefix is not the ledger the end saw
		if (hashText(JSON.stringify(ledger.entries[count - 1])) !== anchor.ledgerTail) return undefined
		const listed = editedFilesOf({
			worktree,
			tree,
			ledger: { ...ledger, entries: ledger.entries.slice(0, count) },
		})
		if (listed.length === 0) return undefined
		const head = params.moment === 'end' ? FROZEN_EDIT_LINES.headEnd : FROZEN_EDIT_LINES.headCommit
		return [
			fillMessage({
				template: head,
				values: {
					verb,
					station: params.moment === 'end' ? params.station : '',
					lot: input.identity.name,
					run: String(anchor.run),
					at: String(anchor.at),
				},
			}),
			...listed.map((each) =>
				fillMessage({
					template: FROZEN_EDIT_LINES.file,
					values: { state: each.state, file: each.file },
				}),
			),
			fillMessage({
				template:
					params.moment === 'end' ? FROZEN_EDIT_LINES.routeEnd : FROZEN_EDIT_LINES.routeCommit,
				values: { tree },
			}),
		]
	} catch {
		return undefined
	}
}

/** The test-code files drifted from `tree` whose hash differs from the freeze `ledger` (the ledger as of the end) held. */
function editedFilesOf(params: {
	worktree: string
	tree: string
	ledger: TddLedger
}): FrozenEditFile[] {
	const { worktree, tree, ledger } = params
	const packageJson = readPackageJson(worktree)
	return driftedFromEnd({ root: worktree, tree }).flatMap(
		function listedOf(file): FrozenEditFile[] {
			if (!isPackageTestCode({ root: worktree, file, packageJson })) return []
			const freeze = fileFreezeOf({ ledger, file, hash: hashTestCode({ root: worktree, file }) })
			if (freeze.kind === 'edited') return [{ state: 'frozen', file }]
			if (freeze.kind === 'editedOpen') return [{ state: 'open', file }]
			return []
		},
	)
}
