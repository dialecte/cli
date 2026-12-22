/**
 * The commits a stack move wrote are held again before the forecast and the registry entry: a stacked lot rebased onto
 * its moved parent under a committer that names a coding-agent host is refused, the move undone to the entry head.
 */
import { parentChangeRequest, recordingHost } from '../../../test/land-lot.ts'
import {
	childHead,
	moveParent,
	originHead,
	storeStackedRepository,
} from '../../../test/land-stack.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { SHORT_SHA_LENGTH } from '../gate-records/gate-records.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { hostSignatures } from '../rules/commit-messages.ts'
import { LANDING_LINES } from './land-lot.constants.ts'
import { landLot } from './land-lot.ts'
import { STACK_LANDING_LINES } from './land-stack.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-12-22T09:00:00Z')
const CHILD = '0002-repo-y'

/**
 * The committer, alone, set to an identity naming the host table's first signature for every commit made from now;
 * `vi.unstubAllEnvs` puts it back.
 */
function commitAsHost(): void {
	const signature = hostSignatures()[0] ?? 'no signature in the host table'
	const identity = signature.includes('@')
		? { name: 'Lot Helper', mail: signature }
		: { name: signature, mail: 'helper@example.test' }
	vi.stubEnv('GIT_COMMITTER_NAME', identity.name)
	vi.stubEnv('GIT_COMMITTER_EMAIL', identity.mail)
}

/** Whether `line` is the identity hold's refusal of a committer naming a coding-agent host. */
function isCommitterRefusal(line: string): boolean {
	return /^lot land: commit [0-9a-f]+ committer names a coding-agent host/.test(line)
}

describe('lot land: the commits a stack move wrote', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it("a linear store stacked lot whose open parent moved, its local committer naming a coding-agent host -> restacked, then the identity hold refuses: the restacked line, the hold's line, the moves-undone line, reset to the entry head, exit 1, nothing pushed", () => {
		const stack = storeStackedRepository()
		const host = recordingHost({ stacks: true, parent: parentChangeRequest() })
		const tip = moveParent({ stack, files: { 'src/p.ts': 'export const p = 1\n' } })
		const head = childHead({ stack })
		commitAsHost()

		const landed = landLot({
			lot: CHILD,
			worktree: stack.child.worktree,
			branch: 'feat/y',
			base: 'main',
			lotFolder: stack.child.lotFolder,
			host: host.host,
			now: NOW,
		})

		expect({
			exitCode: landed.exitCode,
			lines: landed.lines.length,
			restacked: landed.lines[0],
			held: isCommitterRefusal(landed.lines[1] ?? ''),
			last: landed.lines[2],
			head: childHead({ stack }),
			pushed: originHead({ stack, branch: 'feat/y' }),
		}).toEqual({
			exitCode: 1,
			lines: 3,
			restacked: fillMessage({
				template: STACK_LANDING_LINES.restacked,
				values: { parent: 'feat/x', commit: tip.slice(0, SHORT_SHA_LENGTH) },
			}),
			held: true,
			last: LANDING_LINES.moveUndone,
			head,
			pushed: '',
		})
	})
})
