/** The heads a person approved, from the lot folder's `approvals.jsonl`. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { STORE_FILES } from '../store/store.constants.ts'

/**
 * The heads of the lot folder's `approvals.jsonl`, change request `number`'s; none without the file, a line that cannot
 * be read left out.
 *
 * @intent tell which heads were approved
 * @internal
 */
export function approvedHeads(params: { lotFolder: string; number: number }): ReadonlySet<string> {
	const file = join(params.lotFolder, STORE_FILES.approvals)
	if (!existsSync(file)) return new Set()
	const heads = readFileSync(file, 'utf8')
		.split('\n')
		.flatMap(function approvedHead(line) {
			try {
				const parsed = JSON.parse(line) as { head?: unknown; number?: unknown }
				return parsed.number === params.number && typeof parsed.head === 'string'
					? [parsed.head]
					: []
			} catch {
				return []
			}
		})
	return new Set(heads)
}
