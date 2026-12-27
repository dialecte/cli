/**
 * `dialecte lot prime <id> [--json]`: the brief a fresh driving session starts from, read-only (CB1 section 5.3).
 */
import { join } from 'node:path'

import { shownDesignStandingOf } from '../lib/design/design-standing.ts'
import { readEvents } from '../lib/events/read-events.ts'
import { isPresent } from '../lib/file-system.ts'
import { readStoreEntries } from '../lib/handover/handover-store-read.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { JSON_FLAG } from '../lib/parse-invocation.constants.ts'
import { jsonOf, textOf } from '../lib/print/print.ts'
import { readReviewLedger } from '../lib/review-rounds/ledger-rounds.ts'
import { readArguments } from '../lib/review-rounds/round-arguments.ts'
import { handedOverOf } from '../lib/session/handed-over.ts'
import { lotLocalTestsOf } from '../lib/session/local-test-set.ts'
import { readHandoff } from '../lib/session/lot-handoff.ts'
import { lotSessionOf } from '../lib/session/lot-session.ts'
import { primeLines, primeOf } from '../lib/session/prime.ts'
import { lotDamagedExit, lotRefusalExit, lotUsageExit } from '../lib/store/lot-exits.ts'
import { readCheckedLotState, registryOfLotFolder } from '../lib/store/lot-records.ts'
import { isClosedState } from '../lib/store/lot-state.ts'
import { noLotRefusal, requiredLotOf } from '../lib/store/resolve-lot.ts'
import { readStationRecords } from '../lib/store/station-records.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { PRIME_FLAGS, PRIME_USAGE_REASONS } from './lot-prime.constants.ts'
import { lotStatusOfInput } from './lot-status.ts'

import type { Prime } from '../factory/json-schema/generated/prime.schema.generated.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { LotPrimeParams } from './lot-prime.types.ts'

/** The prime of the lot `<id>` names, as text or `--json`; a damaged lot exits 6, an unknown id or a usage error 2. */
export function lotPrime(params: LotPrimeParams): CommandResult {
	const read = readArguments({ argv: params.argv, valueOptions: [], flags: PRIME_FLAGS })
	if (typeof read === 'string')
		return lotUsageExit({ reason: read, json: params.argv.includes(JSON_FLAG) })
	const json = read.flags.has('json')
	const [id, ...extra] = read.words
	if (id === undefined) return lotUsageExit({ reason: PRIME_USAGE_REASONS.noId, json })
	if (extra.length > 0)
		return lotUsageExit({
			reason: fillMessage({
				template: PRIME_USAGE_REASONS.extra,
				values: { extra: extra.join(' ') },
			}),
			json,
		})
	const required = requiredLotOf({ argument: id, cwd: params.cwd, mode: 'read' })
	if ('exitCode' in required) return lotRefusalExit({ lines: required.lines, json })
	const lotFolder = required.lot
	const registry = registryOfLotFolder(lotFolder)
	const entries = readStoreEntries(registry)
	const checked = readCheckedLotState({ lotFolder, registry, entries })
	if (checked === undefined) return lotRefusalExit({ lines: [noLotRefusal(id)], json })
	if ('damage' in checked) return lotDamagedExit({ lotFolder, damage: checked.damage, json })
	const { input } = checked
	const { events } = readEvents({ file: join(lotFolder, STORE_FILES.events) })
	const status = lotStatusOfInput({ input, keep: checked.keep, lotFolder, entries, events })
	const { timeline } = readStationRecords({ lotFolder, input, events })
	const { worktree } = input.identity
	const prime = primeOf({
		status,
		session: lotSessionOf({ events, timeline }),
		records: { events, answers: input.answers, transitions: input.transitions },
		findings: readReviewLedger({ folder: lotFolder }).rows,
		handedOver:
			worktree === null || isClosedState(status.state)
				? null
				: handedOverOf({ timeline, worktree }),
		files: filesOf({ lotFolder }),
		handoff: readHandoff({ root: input.identity.repository, lot: status.lot, events }),
		tests: lotLocalTestsOf({ status }),
	})
	return json
		? { exitCode: 0, output: jsonOf(prime, 2) }
		: { exitCode: 0, output: textOf(primeLines({ prime, status })) }
}

/** The lot folder's own files a fresh session reads: the brief, the plan copy and the last recorded design's copy. */
function filesOf(params: { lotFolder: string }): Prime['files'] {
	const { lotFolder } = params
	const plan = join(lotFolder, STORE_FILES.plan)
	const { hash } = shownDesignStandingOf({ lotFolder }) ?? {}
	const design =
		hash === undefined ? undefined : join(lotFolder, STORE_FILES.designCopies, `${hash}.md`)
	return {
		brief: join(lotFolder, STORE_FILES.brief),
		plan: isPresent(plan) ? plan : null,
		design: design !== undefined && isPresent(design) ? design : null,
	}
}
