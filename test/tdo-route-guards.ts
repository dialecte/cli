/**
 * The guard shape of the rollback route rows (design TDO-1 rows 3.1 to 3.3): a station lot whose TDO case is proven.
 */
import { lotVitestPackage, proveTdo } from './tdo-guard-production.ts'

import type { StationLot } from './lot-station-workspace.types.ts'

/** A station lot worktree holding the TDO case proven (red on the stub, green on the implementation). */
export async function provenTdoLot(): Promise<{ root: string; lot: StationLot }> {
	const { root, lot } = lotVitestPackage()
	await proveTdo(root)
	return { root, lot }
}
