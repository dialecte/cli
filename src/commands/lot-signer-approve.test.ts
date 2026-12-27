/**
 * R8: `lot approve --by` through the person-or-orchestrator row of the signer policy (SGN-1 step 3): a lot session, a
 * station and an agent label are told a person or the orchestrator signs from the main checkout, the host never asked,
 * nothing approved nor queued; a placeholder is refused; a person passes, and the orchestrator on the cli's own lots
 * only.
 */
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { landedLot } from '../../test/lot-review.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLotApprove } from './lot-approve.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const CLI = '@dialecte/cli'

type Expected = { main: string; head: string }

type Row = {
	by: string
	packageName: string
	outcome: string
	exitCode: number
	output: (expected: Expected) => string
	approvers: string[]
	queued: boolean
}

/** The refusal of a lot session, a station or an agent label, with the line a person runs. */
function sessionOf(by: string) {
	return function refusal({ main }: Expected): string {
		return `lot approve: refused: --by ${by} is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout: cd ${main} && npx --no-install dialecte lot approve ${LOT_NAME} --by <person>`
	}
}

function placeholderOutput(): string {
	return 'lot approve: refused: --by <your name> is a placeholder, not a name: sign with your own name'
}

function otherPackageOutput(): string {
	return "lot approve: @dialecte/core lots are approved by a person: --by orchestrator is for the cli's own lots"
}

/** The line of an approval by `by`, queued. */
function approvedOf(by: string) {
	return function approved({ head }: Expected): string {
		return `lot approve: ${LOT_NAME} approved by ${by} on ${head.slice(0, 12)}, change request #7 queued`
	}
}

/** The row of a signer the approval refuses. */
function refusedRowOf(params: { by: string; output: Row['output']; packageName?: string }): Row {
	return {
		packageName: CLI,
		...params,
		outcome: 'refused, nothing written',
		exitCode: 2,
		approvers: [],
		queued: false,
	}
}

/** The row of a signer whose approval is recorded and queued. */
function approvedRowOf(params: { by: string }): Row {
	return {
		...params,
		packageName: CLI,
		outcome: 'approved and queued',
		exitCode: 0,
		output: approvedOf(params.by),
		approvers: [params.by],
		queued: true,
	}
}

const ROWS: Row[] = [
	refusedRowOf({ by: 'lot-session', output: sessionOf('lot-session') }),
	refusedRowOf({ by: 'test-writer', output: sessionOf('test-writer') }),
	refusedRowOf({ by: 'claude', output: sessionOf('claude') }),
	refusedRowOf({ by: 'independent-reviewer', output: sessionOf('independent-reviewer') }),
	refusedRowOf({ by: '<your name>', output: placeholderOutput }),
	refusedRowOf({ by: 'orchestrator', output: otherPackageOutput, packageName: '@dialecte/core' }),
	approvedRowOf({ by: 'michelguerin' }),
	approvedRowOf({ by: 'orchestrator' }),
]

/** Who `approvals.jsonl` names; none without the file. */
function approversIn(lotFolder: string): string[] {
	const file = join(lotFolder, 'approvals.jsonl')
	if (!existsSync(file)) return []
	return readFileSync(file, 'utf8')
		.split('\n')
		.filter(Boolean)
		.map((line) => (JSON.parse(line) as { by: string }).by)
}

describe(
	'lot approve --by is a person or the orchestrator',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ROWS)(
			'--by $by of $packageName -> $outcome',
			({ by, packageName, exitCode, output, approvers, queued }) => {
				const lot = landedLot({ packageName })
				const main = realpathSync(lot.workspace.repository)
				const { host, calls } = recordingHost({
					existing: lot.changeRequest,
					checks: {
						head: lot.head,
						state: 'green',
						failing: [],
						pending: [],
						checks: [{ name: 'ci-ok', outcome: 'passed' }],
					},
				})

				const result = runLotApprove({ cwd: main, argv: [LOT_NAME, '--by', by], host })

				expect({
					exitCode: result.exitCode,
					output: result.output,
					approvers: approversIn(lot.lotFolder),
					queued: calls.includes('queue 7'),
					asked: calls.length > 0,
				}).toEqual({
					exitCode,
					output: output({ main, head: lot.head }),
					approvers,
					queued,
					asked: queued,
				})
			},
		)
	},
)
