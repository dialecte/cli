/**
 * The findings ledger of a lot's review rounds: a markdown table `| id | round | severity | file:line |
 * finding | state |` in the hand-over folder. A finding is appended right after the table's last row, a
 * decision rewrites one row's state cell; every other byte of the file stays as it was, so a ledger
 * written or annotated by hand stays readable.
 */

import { lockFolderOfRecordFile } from '../store/record-lock-folder.ts'
import { updateRecord } from '../store/update-record.ts'
import { escapeCell, findLedgerTable } from './ledger-table.ts'
import {
	DECISION_STATES,
	FINDING_ID_PATTERN,
	LEDGER_TABLE_HEAD,
	ROUND_PATTERN,
} from './review-rounds.constants.ts'

import type { TemporaryFileSeam } from '../store/store.types.ts'
import type { DecisionState, MarkdownTable } from './review-rounds.types.ts'

/**
 * Appends the finding `| R<round>-<k> | ... | open |` to the ledger at `path` (made when absent) and
 * answers its id: k is one past the highest number of the round's ids in the id cells. The ledger is read, the id
 * computed and the row written under the record lock, so two writers never share an id; a lock not taken in time
 * throws its line and writes nothing.
 */
export function appendFinding(params: {
	path: string
	/** The hand-over folder's name, in the title of a new ledger. */
	title: string
	round: number
	severity: string
	at: string
	finding: string
	/** Called once the ledger's temporary file is written and before it replaces the ledger. */
	afterTemporaryWritten?: TemporaryFileSeam
}): string {
	let id = ''
	const refusal = updateReviewFile({
		path: params.path,
		afterTemporaryWritten: params.afterTemporaryWritten,
		change: function addFinding(text) {
			const lines = text.split('\n')
			const table = findLedgerTable(lines)
			const numbers = (table?.rows ?? []).map(function numberInRound(row) {
				const found = FINDING_ID_PATTERN.exec(row.id)
				return found && Number(found[1]) === params.round ? Number(found[2]) : 0
			})
			id = `R${params.round}-${Math.max(0, ...numbers) + 1}`
			const row = `| ${id} | ${params.round} | ${params.severity} | ${escapeCell(params.at)} | ${escapeCell(params.finding)} | open |`
			return {
				text: textWithRow({
					lines,
					table,
					title: `# Findings ledger - ${params.title}`,
					head: LEDGER_TABLE_HEAD,
					row,
				}),
			}
		},
	})
	if (refusal !== undefined) throw new Error(refusal)
	return id
}

/**
 * Changes the review file at `path` (a ledger or a decisions file) under the record lock of its lot, or of its own
 * folder when that is no lot's: `change` gets the text read under the lock (empty for an absent file) and answers
 * the whole new text or the line of its refusal. The line of why nothing was written, or undefined once written.
 */
export function updateReviewFile(params: {
	path: string
	change: (text: string) => { text: string } | { refuse: string }
	afterTemporaryWritten?: TemporaryFileSeam
}): string | undefined {
	const outcome = updateRecord({
		path: params.path,
		lockFolder: lockFolderOfRecordFile({ path: params.path }),
		update: function changeReviewText(text) {
			return params.change(text ?? '')
		},
		afterTemporaryWritten: params.afterTemporaryWritten,
	})
	return 'refused' in outcome ? outcome.refused : undefined
}

/** The file's text with `row` written in: after the table's last row, else the header (and the title) first. */
export function textWithRow(params: {
	lines: string[]
	table: Pick<MarkdownTable, 'lastLine'> | undefined
	title: string
	head: string
	row: string
}): string {
	const { lines, table, row } = params
	const text = lines.join('\n')
	if (table) {
		const lineEnd = lines[table.lastLine].endsWith('\r') ? '\r' : ''
		const written = [...lines]
		written.splice(table.lastLine + 1, 0, `${row}${lineEnd}`)
		return written.join('\n')
	}
	if (text === '') return `${params.title}\n\n${params.head}${row}\n`
	return `${text}${text.endsWith('\n') ? '' : '\n'}\n${params.head}${row}\n`
}

/**
 * The state `lot decide` writes from its words (`fixed 3 with R3-1` → `fixed 3 (with R3-1)`), or the
 * usage error when the words name no state or miss its value.
 */
export function parseDecision(words: string[]): DecisionState | string {
	const [state, ...rest] = words
	const value = rest.join(' ').trim()
	if (state === 'open' || state === 'fix-to-verify')
		return rest.length === 0
			? { written: state === 'open' ? 'open' : 'fix to verify' }
			: `${state} takes no value`
	if (state === 'fixed') {
		const [round, ...note] = rest
		if (!ROUND_PATTERN.test(round ?? ''))
			return 'fixed takes the round that verified the fix: fixed <round> [note]'
		const text = note.join(' ').trim()
		return {
			written: text ? `fixed ${round} (${escapeCell(text)})` : `fixed ${round}`,
			fixedRound: Number(round),
		}
	}
	if (state === 'accepted' || state === 'logged')
		return value
			? { written: `${state} (${escapeCell(value)})` }
			: `${state} takes a non-empty ${state === 'accepted' ? 'reason' : 'where'}`
	return `unknown state ${JSON.stringify(state ?? '')}; states: ${DECISION_STATES.join(', ')}`
}

/** Rewrites the state cell of `row` in `line`, keeping the rest of the line byte for byte. */
export function replaceStateCell(params: { line: string; written: string }): string {
	const { line } = params
	const lineEnd = line.endsWith('\r') ? '\r' : ''
	const body = lineEnd ? line.slice(0, -1) : line
	const pipes = [...body.matchAll(/(?<!\\)\|/g)].map((match) => match.index)
	const closed = body.trimEnd().endsWith('|') && pipes.length >= 2
	const start = closed ? pipes[pipes.length - 2] : pipes[pipes.length - 1]
	const end = closed ? pipes[pipes.length - 1] : body.length
	return `${body.slice(0, start + 1)} ${params.written}${closed ? ' ' : ''}${body.slice(end)}${lineEnd}`
}
