/**
 * `lot approve` on a lot whose worktree's gate config does not validate: the config cannot tell which list records the
 * tests, so approve refuses with the config's finding, nothing recorded.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { findingOf } from '../../test/gate-config-finding.ts'
import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { REVIEWER } from '../../test/lot-review.constants.ts'
import { landedLot } from '../../test/lot-review.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { CLI_PACKAGE } from '../lib/skills/cli-invocations.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { CONFIG_FILES, GATE_EVIDENCE_TEXTS } from '../lib/tdd/gate-evidence.constants.ts'
import { LOT_APPROVE_LINES } from './lot-approve.constants.ts'
import { runLotApprove } from './lot-approve.ts'

import { describe, expect, it } from 'vitest'

const INVALID_GATE_PACKAGE = {
	name: CLI_PACKAGE,
	dialecte: { gate: { skip: { nowhere: 'no such step' } } },
}

describe(
	'lot approve on a gate config that does not validate',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('A-6 exits 1 with the config finding and records nothing', () => {
			const lot = landedLot({ packageJson: INVALID_GATE_PACKAGE })

			const approve = runLotApprove({
				cwd: lot.workspace.repository,
				argv: [LOT_NAME, '--by', REVIEWER],
				host: recordingHost({
					existing: lot.changeRequest,
					checks: {
						head: lot.head,
						state: 'green',
						failing: [],
						pending: [],
						checks: [{ name: 'ci-ok', outcome: 'passed' }],
					},
					queueKind: { kind: 'queue', noun: 'merge queue' },
				}).host,
				now: new Date('2026-11-23T10:00:00Z'),
			})

			expect(approve.exitCode).toBe(1)
			expect(approve.output).toContain(
				fillMessage({
					template: LOT_APPROVE_LINES.failingTests,
					values: {
						reason: `${fillMessage({
							template: GATE_EVIDENCE_TEXTS.configInvalid,
							values: { worktree: lot.worktree, finding: findingOf(INVALID_GATE_PACKAGE) },
						})}${fillMessage({
							template: GATE_EVIDENCE_TEXTS.configRoute,
							values: { file: CONFIG_FILES['package.json'], lot: LOT_NAME },
						})}`,
					},
				}),
			)
			expect(existsSync(join(lot.lotFolder, STORE_FILES.approvals))).toBe(false)
		})
	},
)
