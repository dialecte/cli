/**
 * `decisions.md` in a lot's hand-over folder: the decisions made outside the findings ledger (the user's
 * above all), one row `| decision | by | when |` each. `lot choice` appends a row the way `lot finding`
 * appends a finding; `decisions-table.ts` reads the rows back.
 */
import { textWithRow, updateReviewFile } from './findings-ledger.ts'
import { escapeCell, findTable } from './ledger-table.ts'
import { DECISIONS_FIRST_CELL, DECISIONS_TABLE_HEAD } from './review-rounds.constants.ts'

import type { TemporaryFileSeam } from '../store/store.types.ts'

/** Appends `| <decision> | <by> | <when> |` to the decisions file at `path` (made when absent), under the record lock; a lock not taken in time throws its line. */
export function appendDecision(params: {
	path: string
	/** The hand-over folder's name, in the title of a new file. */
	title: string
	decision: string
	by: string
	/** The day, `yyyy-mm-dd`. */
	when: string
	/** Called once the file's temporary file is written and before it replaces the file. */
	afterTemporaryWritten?: TemporaryFileSeam
}): void {
	const refusal = updateReviewFile({
		path: params.path,
		afterTemporaryWritten: params.afterTemporaryWritten,
		change: function addDecision(text) {
			const lines = text.split('\n')
			return {
				text: textWithRow({
					lines,
					table: findTable({ lines, firstCell: DECISIONS_FIRST_CELL }),
					title: `# Decisions - ${params.title}`,
					head: DECISIONS_TABLE_HEAD,
					row: `| ${escapeCell(params.decision)} | ${escapeCell(params.by)} | ${params.when} |`,
				}),
			}
		},
	})
	if (refusal !== undefined) throw new Error(refusal)
}
