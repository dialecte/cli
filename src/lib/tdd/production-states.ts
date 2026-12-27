/**
 * The production states the ledger keeps: per base, each production file changed since it, by its
 * content, for every state a receipt names. A red or a green taken while production moved back from the
 * newest content the lot reached to an earlier one (a file back at its content at the base, or at an
 * earlier receipt's) is flagged `rollback`.
 */
import { readGit } from '../git.ts'
import { isRollbackReceipt } from './counting-receipts.ts'
import { readPackageDeclaration } from './package-declaration.ts'
import {
	hashEntry,
	hashProduction,
	isProductionPath,
	listChangedSince,
	readSyncOutputs,
} from './tdd-files.ts'
import { DELETED_PRODUCTION_FILE } from './tdd.constants.ts'

import type { PackageJson } from '../package-json.types.ts'
import type { PackageDeclaration } from './package-declaration.types.ts'
import type {
	HashedTestCase,
	ProductionState,
	SyncOutputs,
	TddEntry,
	TddLedger,
	TddReceipt,
} from './tdd.types.ts'
import type { TestCodePresence } from './test-code-presence.types.ts'

/**
 * The production state of the package now: its `hashProduction`, the base, its production files changed
 * since that base, each by its entry (`hashEntry`: a link by its target text); the refusal of a folder among them.
 * The sync outputs are read once, for both.
 */
export function readProductionState(params: {
	root: string
	base: string
	/** The run's presence map of the change since the base. */
	presence: TestCodePresence
	packageJson: PackageJson
	/** The run's declaration, when its entry read it; else read here, once for both. */
	declaration?: PackageDeclaration
	/** The run's sync outputs (`readSyncOutputs`), when its entry read them; else read here, once for both. */
	syncOutputs?: SyncOutputs
}): ProductionState | { refusal: string } {
	const { root, base } = params
	const syncOutputs = params.syncOutputs ?? readSyncOutputs(root)
	const read = params.declaration
		? { declaration: params.declaration }
		: readPackageDeclaration({ root })
	if ('unread' in read) return { refusal: read.unread.text }
	const { declaration } = read
	const files: Record<string, string> = {}
	for (const file of listChangedSince(params)) {
		if (!isProductionPath({ root, file, declaration, syncOutputs })) continue
		const entry = hashEntry({ root, file })
		if ('refusal' in entry) return entry
		files[file] = entry.hash
	}
	const deleted = readGit({
		root,
		args: ['diff', '--name-only', '--relative', '--no-renames', '--diff-filter=D', base],
	})
	for (const file of deleted.split('\n'))
		if (file && isProductionPath({ root, file, declaration, syncOutputs }))
			files[file] = DELETED_PRODUCTION_FILE
	const hash = hashProduction({ root, declaration, syncOutputs })
	if (typeof hash !== 'string') return hash
	return { hash, base, files }
}

/**
 * The production files moved back: the ledger's receipts walked in order (states recorded with the
 * current base only, a receipt whose state is unrecorded skipped), holding each file's newest content (at
 * first its content at the base) and every content it reached. A state moves a file back when the file's
 * content there differs from its newest and is one it reached before (at the base or at a state that
 * advanced). A receipt advances, its state's contents becoming the newest and reached, when it is an advancing
 * green (`advancesState`: a green not flagged `rollback`) or its state moved nothing back: a put back that only
 * reds, refusals or unchanged receipts saw stays put back and adds no content, a step a green proved (an
 * experiment undone and kept) or a state moving nothing back becomes the newest. The current state's files moved
 * back, sorted.
 */
export function filesMovedBack(params: { ledger: TddLedger; current: ProductionState }): string[] {
	const { current } = params
	const states = params.ledger.production?.[current.base] ?? {}
	let newest: Record<string, string> = {}
	const had = new Map<string, Set<string>>()
	for (const entry of params.ledger.entries) {
		if (entry.kind === 'freeze' || !Object.hasOwn(states, entry.productionHash)) continue
		const files = states[entry.productionHash]
		// a state put back adds no content: a file moved forward there is not back when it comes again
		if (!advancesState(entry) && movedBackFrom({ files, newest, had }).length > 0) continue
		newest = files
		for (const [file, content] of Object.entries(files))
			had.set(file, (had.get(file) ?? new Set<string>()).add(content))
	}
	return movedBackFrom({ files: current.files, newest, had }).sort()
}

/** A green that is not flagged `rollback`: it leaves the state it was taken at as the newest. */
export function advancesState(entry: TddEntry): entry is TddReceipt & { kind: 'green' } {
	return entry.kind === 'green' && !isRollbackReceipt(entry)
}

/**
 * The cases of a green run flagged `rollback`: with a production file moved back (`movedBack` not empty), those
 * with no unflagged green of their own test call (`caseHash`) in the ledger before (a refactor that keeps a proven
 * case green is not flagged).
 */
export function rollbackCasesOf(params: {
	ledger: TddLedger
	cases: readonly HashedTestCase[]
	movedBack: readonly string[]
}): HashedTestCase[] {
	const { ledger, cases, movedBack } = params
	if (movedBack.length === 0) return []
	return cases.filter(
		(testCase) =>
			!ledger.entries.some(
				(entry) =>
					advancesState(entry) &&
					entry.file === testCase.file &&
					entry.name === testCase.name &&
					entry.project === testCase.project &&
					entry.caseHash === testCase.caseHash,
			),
	)
}

/**
 * The files of a state back at an earlier content: differing from the newest, and at their content at the
 * base (absent from the state) or at one they reached.
 */
function movedBackFrom(params: {
	files: Record<string, string>
	newest: Record<string, string>
	had: Map<string, Set<string>>
}): string[] {
	const { files, newest, had } = params
	return [...new Set([...Object.keys(newest), ...Object.keys(files)])].filter((file) => {
		const content = files[file]
		if (content === newest[file]) return false
		return content === undefined || (had.get(file)?.has(content) ?? false)
	})
}
