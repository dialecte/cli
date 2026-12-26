/**
 * One writer process: appends five notes to the test stream of the repository named. It answers by its exit code
 * alone: 0 when all five were appended. `node append-child.ts <root> <lot>`.
 */
import { randomBytes } from 'node:crypto'

import { appendRecord } from '../append-record.ts'
import { composeRecord } from '../compose-record.ts'
import { recordStampOf } from '../ulid.ts'
import {
	NOTE_DRAFT,
	PRIVATE_REPOSITORIES,
	QUIET_CHECKS,
	TEST_KINDS,
} from './test-kinds.constants.ts'

const [root, lot] = process.argv.slice(2)

for (let turn = 0; turn < 5; turn += 1) {
	const stamp = recordStampOf({ at: new Date(), random: randomBytes(10) })
	const result = appendRecord({
		root,
		stream: `lots/${lot}`,
		kind: 'note',
		registry: TEST_KINDS,
		checks: QUIET_CHECKS,
		repositories: PRIVATE_REPOSITORIES,
		compose: function compose() {
			return composeRecord({
				draft: { ...NOTE_DRAFT, stamp, subject: { kind: 'lot', id: lot } },
				registry: TEST_KINDS,
				checks: QUIET_CHECKS,
				repositories: PRIVATE_REPOSITORIES,
			})
		},
	})
	if (!result.ok) process.exit(1)
}
