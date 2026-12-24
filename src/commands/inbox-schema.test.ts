/** `inbox --json`: each status in `waiting` is a status of `lot-status.schema.json`, version 1. */
import { createInboxWorkspaces, inboxIn } from '../../test/inbox-workspace.ts'
import { lotStatusJsonDefFaultsOf } from '../../test/lot-status-schema.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type FormRow = { title: string; words: string[] }

const FORMS: FormRow[] = [
	{ title: 'the lots that wait', words: ['--json'] },
	{ title: 'the lots that wait, the simulated ones too', words: ['--json', '--simulated'] },
]

describe('inbox --json waiting', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(FORMS)(
		'$title -> every status has version 1 and no fault against the status schema',
		(row) => {
			const { scl } = createInboxWorkspaces()
			const { waiting } = JSON.parse(inboxIn({ cwd: scl.repository, words: row.words }).output) as {
				waiting: { schema?: unknown }[]
			}

			expect({
				count: waiting.length > 0,
				statuses: waiting.map((status) => ({
					version: status.schema,
					faults: lotStatusJsonDefFaultsOf(status),
				})),
			}).toEqual({
				count: true,
				statuses: waiting.map(() => ({ version: 1, faults: [] })),
			})
		},
	)
})
