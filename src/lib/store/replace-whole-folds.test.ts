/**
 * The records the cli wrote through a private temporary copy are written through `replaceWhole`. One property only
 * `replaceWhole` gives: a symbolic link at the record's path is refused (the rename would replace the link, not
 * write the file it names), and the file the link names is left as it was.
 */
import { lstatSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { gateRecordOf, withHeldSequence } from '../../../test/gate-record-fixtures.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../../test/scratch-checks.constants.ts'
import { createScratchRepository, temporaryFolder } from '../../../test/scratch-repository.ts'
import { commonGitDirOf } from '../../../test/scratch-tree.ts'
import { writeCorpusLock } from '../corpus/corpus-lock.ts'
import { LOCK_FILE } from '../corpus/corpus.constants.ts'
import { storeCheckRecord } from '../gate-records/check-store.ts'
import { CHECK_STORE_FOLDER, RULES_RECORD_FILE } from '../gate-records/gate-records.constants.ts'
import { writeRecord } from '../gate-records/gate-records.ts'
import { writeTagsFile } from '../knowledge/standard/standard-index-folder.ts'
import { incrementalCachePathOf, storeIncrementalFile } from '../mutation/incremental-cache.ts'
import { ledgerKeyOf, withLedgerLock } from '../mutation/ledger.ts'
import { UNCLASSIFIED_FAMILY } from '../mutation/mutation-agent.constants.ts'
import {
	MUTATION_APPLIED_RUNS_FILE,
	MUTATION_FAMILIES,
	MUTATION_LEDGER_FILE,
	MUTATION_RECORDS_PATH,
} from '../mutation/mutation.constants.ts'
import { recordKeys } from '../mutation/records-write.ts'
import { mutationStoreFolderOf, packageNameOf } from '../mutation/run-store.ts'
import {
	CHECK_TREE,
	INCREMENTAL_KEY,
	INCREMENTAL_PACKAGE_HASH,
	LINKED_TARGET_TEXT,
	TAGS_FILE_NAME,
} from './replace-whole-folds.constants.ts'
import { REPLACED_LINK_REFUSAL } from './store.constants.ts'
import { updateRecord } from './update-record.ts'

import { describe, expect, it } from 'vitest'

type Workspace = { root: string; folder: string }

type FoldRow = {
	name: string
	/** Where the record lives, the folder it needs made. */
	linkAt: (workspace: Workspace) => string
	/** The public write of the record. */
	write: (workspace: Workspace) => void
}

/** Takes the ledger lock and marks the state changed, so the lock writes the ledger and the applied runs. */
function changeLedger(root: string): void {
	withLedgerLock({
		root,
		work: function markChanged(state) {
			state.changed = true
		},
	})
}

const ROWS: FoldRow[] = [
	{
		name: "the check store's record (storeCheckRecord) -> a link at its path is refused, the file it names unchanged",
		linkAt: ({ root }) => join(commonGitDirOf(root), CHECK_STORE_FOLDER, `${CHECK_TREE}.json`),
		write: ({ root }) =>
			withHeldSequence({ root }, (held) =>
				storeCheckRecord({
					held,
					record: gateRecordOf({
						key: {
							tree: CHECK_TREE,
							lockHash: 'b'.repeat(64),
							commandHash: 'c'.repeat(64),
							linked: 'd'.repeat(64),
						},
					}),
				}),
			),
	},
	{
		name: 'the corpus lock (writeCorpusLock) -> a link at its path is refused, the file it names unchanged',
		linkAt: ({ folder }) => join(folder, LOCK_FILE),
		write: ({ folder }) => writeCorpusLock({ cache: folder, lock: { source: { files: 1 } } }),
	},
	{
		name: 'the standard tags file (writeTagsFile) -> a link at its path is refused, the file it names unchanged',
		linkAt: ({ folder }) => join(folder, TAGS_FILE_NAME),
		write: ({ folder }) =>
			writeTagsFile({
				path: join(folder, TAGS_FILE_NAME),
				content: { vocabulary: { tags: [], attributes: [], values: [] }, tagLinks: {} },
			}),
	},
	{
		name: "the mutation stores' writers (storeIncrementalFile, a caller of the private writer) -> a link at the cached file is refused, the file it names unchanged",
		linkAt: ({ root }) =>
			incrementalCachePathOf({
				root,
				packageHash: INCREMENTAL_PACKAGE_HASH,
				key: INCREMENTAL_KEY,
			}),
		write: ({ root, folder }) => {
			const incrementalFile = join(folder, 'incremental.json')
			writeFileSync(incrementalFile, '{"files":{}}\n')
			storeIncrementalFile({
				root,
				packageHash: INCREMENTAL_PACKAGE_HASH,
				key: INCREMENTAL_KEY,
				incrementalFile,
			})
		},
	},
	{
		name: 'the locked record write (updateRecord) -> a link at its path is refused, the file it names unchanged',
		linkAt: ({ folder }) => join(folder, 'record.json'),
		write: ({ folder }) =>
			updateRecord({
				path: join(folder, 'record.json'),
				lockFolder: folder,
				update: () => ({ text: '{}\n' }),
			}),
	},
	{
		name: "the mutation ledger's file (withLedgerLock, ledger.ts) -> a link at the ledger is refused, the file it names unchanged",
		linkAt: ({ root }) => join(mutationStoreFolderOf(root), MUTATION_LEDGER_FILE),
		write: ({ root }) => changeLedger(root),
	},
	{
		name: "the mutation ledger's applied runs (withLedgerLock, ledger.ts) -> a link at the applied runs is refused, the file it names unchanged",
		linkAt: ({ root }) => join(mutationStoreFolderOf(root), MUTATION_APPLIED_RUNS_FILE),
		write: ({ root }) => changeLedger(root),
	},
	{
		name: 'the mutation records file (recordKeys, records-write.ts) -> a link at the records file is refused, the file it names unchanged',
		linkAt: ({ root }) => join(root, MUTATION_RECORDS_PATH),
		write: ({ root }) => {
			const packageName = packageNameOf(root)
			const folder = mutationStoreFolderOf(root)
			mkdirSync(folder, { recursive: true })
			writeFileSync(
				join(folder, MUTATION_LEDGER_FILE),
				JSON.stringify({
					[ledgerKeyOf({ packageName, key: 'survivor-1' })]: {
						file: 'src/a.ts',
						line: 1,
						mutation: 'x',
						lineHash: 'h',
						package: packageName,
						firstSeen: { runId: 'run-1', tree: CHECK_TREE, lot: 'lot-a' },
						state: 'new',
					},
				}),
			)
			recordKeys({
				root,
				file: 'src/a.ts',
				family: MUTATION_FAMILIES.find((family) => family !== UNCLASSIFIED_FAMILY)!,
				reason: 'no output can change',
				removable: false,
			})
		},
	},
	{
		name: 'rules and quality records (writeRecord) -> a link at the record is refused, the file it names unchanged',
		linkAt: ({ root }) => join(commonGitDirOf(root), RULES_RECORD_FILE),
		write: ({ root }) => writeRecord({ root, name: RULES_RECORD_FILE, record: { schema: 1 } }),
	},
]

describe('records folded onto replaceWhole', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it.each(ROWS)('$name', (row) => {
		const workspace: Workspace = {
			root: createScratchRepository({ 'src/a.ts': 'export {}\n' }),
			folder: temporaryFolder('replace-whole-folds-'),
		}
		const target = join(workspace.folder, 'target.json')
		writeFileSync(target, LINKED_TARGET_TEXT)
		const link = row.linkAt(workspace)
		mkdirSync(join(link, '..'), { recursive: true })
		symlinkSync(target, link)

		let failure = ''
		try {
			row.write(workspace)
		} catch (error) {
			failure = error instanceof Error ? error.message : String(error)
		}

		expect({
			failure: failure.includes(REPLACED_LINK_REFUSAL),
			linkKept: lstatSync(link).isSymbolicLink(),
			targetText: readFileSync(target, 'utf8'),
		}).toEqual({ failure: true, linkKept: true, targetText: LINKED_TARGET_TEXT })
	})
})
