import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { NAMESPACE_IMPORT_NAME } from './additive-change.constants.ts'
import { BASE_LACKS_LOT_SYMBOL_LINE, LOT_SYMBOL_ALL_NAMES } from './tdd.constants.ts'

import type { LotSymbolEvidence } from './lot-symbol-evidence.types.ts'

/** The lines printed directly under a case the base cannot run: one per evidence entry; none without evidence. */
export function evidenceLinesOf(evidence: LotSymbolEvidence | undefined): string[] {
	return (evidence ?? []).map((entry) =>
		fillMessage({
			template: BASE_LACKS_LOT_SYMBOL_LINE,
			values: {
				file: entry.file,
				target: entry.target,
				names: entry.names.includes(NAMESPACE_IMPORT_NAME)
					? LOT_SYMBOL_ALL_NAMES
					: [...entry.names, ...(entry.keys ?? [])].join(', '),
			},
		}),
	)
}
