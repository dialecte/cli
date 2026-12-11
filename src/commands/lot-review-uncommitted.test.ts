/**
 * `lot review`'s approve line on an uncommitted worktree: the one commit-first reason alone, as `lot approve` would
 * refuse (never the misleading "rewrite that record" reason). A lot no longer at work gets its state reason instead.
 */
import { commitFirstReasonFor } from '../../test/commit-first.ts'
import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { landedLot } from '../../test/lot-review.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { LOT_APPROVE_LINES } from './lot-approve.constants.ts'
import { LOT_REVIEW_LINES } from './lot-review.constants.ts'
import { runLotReview } from './lot-review.ts'

import { describe, expect, it } from 'vitest'

const UNTRACKED = 'src/new.ts'

describe(
	'lot review - the approve line of an uncommitted worktree',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('an untracked file -> approve would refuse with the one commit-first reason, nothing else', () => {
			const lot = landedLot()
			writeFiles({ root: lot.worktree, files: { [UNTRACKED]: 'export {}\n' } })
			const { host } = recordingHost({
				existing: lot.changeRequest,
				checks: {
					head: lot.head,
					state: 'green',
					failing: [],
					pending: [],
					checks: [{ name: 'ci-ok', outcome: 'passed' }],
				},
			})

			const result = runLotReview({
				cwd: lot.workspace.repository,
				argv: [LOT_NAME, '--no-open'],
				host,
			})

			expect(result.output.split('\n')).toContain(
				fillMessage({
					template: LOT_REVIEW_LINES.approveRefused,
					values: { reasons: commitFirstReasonFor({ lot: LOT_NAME, paths: [UNTRACKED] }) },
				}),
			)
		})

		it.each(['committed', 'canceled', 'failed'] as const)(
			"a %s lot with an untracked file -> approve would refuse with the lot's state alone, not the commit-first reason",
			(state) => {
				const lot = landedLot({ state })
				writeFiles({ root: lot.worktree, files: { [UNTRACKED]: 'export {}\n' } })
				const { host } = recordingHost({
					existing: lot.changeRequest,
					checks: {
						head: lot.head,
						state: 'green',
						failing: [],
						pending: [],
						checks: [{ name: 'ci-ok', outcome: 'passed' }],
					},
				})

				const result = runLotReview({
					cwd: lot.workspace.repository,
					argv: [LOT_NAME, '--no-open'],
					host,
				})

				expect(result.output.split('\n')).toContain(
					fillMessage({
						template: LOT_REVIEW_LINES.approveRefused,
						values: {
							reasons: fillMessage({
								template: LOT_APPROVE_LINES.lotNotApprovable,
								values: { state },
							}),
						},
					}),
				)
			},
		)
	},
)
