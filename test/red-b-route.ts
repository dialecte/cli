/**
 * The lots of design RDB-1a step 3's route rows: a lot whose test file a sibling's edit outdated, built with the real
 * verbs up to the first refused red run.
 */
import { redBLotAt, redBTestTextOf } from './red-b-lot.ts'
import { writeFiles } from './scratch-repository.ts'

import type { RedBFile, RedBLot } from './red-b-lot.types.ts'

/**
 * The lot with `before` red at its first run (the production of phase 2 `sum`), then the test-writer's edit: the test
 * file becomes `after` (and `module` the production the implementer has made by then, when the lot adds one).
 */
export async function editedFileLot(params: {
	before: RedBFile
	after: RedBFile
	sum: string
	headFiles?: Record<string, string>
	module?: { file: string; text: string }
}): Promise<RedBLot> {
	const lot = await redBLotAt({
		phase: 2,
		files: [params.before],
		sumAtPhase2: params.sum,
		...(params.headFiles && { headFiles: params.headFiles }),
	})
	writeFiles({
		root: lot.root,
		files: {
			[params.after.file]: redBTestTextOf(params.after),
			...(params.module && { [params.module.file]: params.module.text }),
		},
	})
	return lot
}
