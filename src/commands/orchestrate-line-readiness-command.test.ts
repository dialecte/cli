/**
 * `lineReadinessOf` and `orchestrate person-lines` on the command of a person line: only this cli's own command is
 * judged, a line that would only print the help is refused, and a refused line asks neither the host nor the verb.
 */
import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { REVIEWER } from '../../test/lot-review.constants.ts'
import { landedLot } from '../../test/lot-review.ts'
import { writeQueueFile } from '../../test/person-queue-file.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { findPackageFolder } from '../lib/find-package-folder.ts'
import { lineReadinessOf } from './orchestrate-line-readiness.ts'
import { orchestratePersonLines } from './orchestrate-person-lines.ts'

import { describe, expect, it } from 'vitest'

const NOT_THIS_CLI =
	"the command is not this cli: after && comes dialecte, npx --no-install dialecte in a folder that installs @dialecte/cli, or node with this cli's own file"
const ONLY_HELP = 'the line only prints the help: -h or --help stands in it'
const NOT_APPROVE = 'not an approve line'
const APPROVE = `lot approve ${LOT_NAME} --by ${REVIEWER}`
const SINCE = '2026-12-20T01:20:00Z'

/** A landed lot with green checks, approvable, and the calls its host receives. */
function approvableLot() {
	const lot = landedLot()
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
	return { repository: lot.workspace.repository, host, calls }
}

describe('lineReadinessOf - the command of a line', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('W1 another program before lot approve of an approvable lot -> refused, the host never asked', () => {
		const { repository, host, calls } = approvableLot()
		const text = `cd ${repository} && git push ${APPROVE}`

		expect({ readiness: lineReadinessOf({ text, host }), calls }).toEqual({
			readiness: { state: 'refused', verb: null, reasons: [NOT_THIS_CLI] },
			calls: [],
		})
	})

	it('W2 a quoted reason holding operators, a group and a # -> ready', () => {
		const { repository, host } = approvableLot()
		const text = `cd ${repository} && dialecte ${APPROVE} --reason "checks green; reviewed (round 2) # 4"`

		expect(lineReadinessOf({ text, host })).toEqual({
			state: 'ready',
			verb: 'approve',
			reasons: [],
		})
	})

	it.each(['gate --fast', 'tdd lot approve'])(
		'W3 dialecte %s -> unchecked, not an approve line, the host never asked',
		(command) => {
			const { repository, host, calls } = approvableLot()
			const text = `cd ${repository} && dialecte ${command}`

			expect({ readiness: lineReadinessOf({ text, host }), calls }).toEqual({
				readiness: { state: 'unchecked', verb: null, reasons: [NOT_APPROVE] },
				calls: [],
			})
		},
	)

	it('W4 another program before lot approve, in the queue -> would refuse, held, with the reason, exit 0', () => {
		const { repository, host } = approvableLot()
		const text = `cd ${repository} && git push ${APPROVE}`
		const queue = writeQueueFile({
			lines: [
				{ driver: 'driver-a', lot: LOT_NAME, kind: 'line', state: 'open', text, time: SINCE },
			],
		})

		expect(
			orchestratePersonLines({
				cwd: temporaryFolder('dialecte-person-lines-cwd-'),
				queue,
				json: false,
				host,
				sharedTemporaryRoots: [],
			}),
		).toEqual({
			exitCode: 0,
			output: [
				`person queue ${queue}: 1 open (1 line, 0 questions), 0 closed, 0 damaged`,
				'driver-a',
				`  line ${LOT_NAME} · open since ${SINCE} · would refuse`,
				`    held: ${text}`,
				`    reason: ${NOT_THIS_CLI}`,
			].join('\n'),
		})
	})

	it("W6 node with this repository's own source entry, no cli folder given -> judged as this cli", () => {
		const text = `cd ${findPackageFolder()} && node src/cli.ts lot accept 4 --lot ${LOT_NAME} --by ${REVIEWER}`

		expect(lineReadinessOf({ text })).toEqual({
			state: 'unchecked',
			verb: null,
			reasons: [NOT_APPROVE],
		})
	})

	it.each([
		`${APPROVE} --reason -h`,
		`${APPROVE} --reason --help`,
		`lot approve ${LOT_NAME} -h --by ${REVIEWER}`,
		`lot design ${LOT_NAME} --approve --by ${REVIEWER} --reason -h`,
	])('W7 dialecte %s -> only the help, refused, the host never asked', (command) => {
		const { repository, host, calls } = approvableLot()
		const text = `cd ${repository} && dialecte ${command}`

		expect({
			readiness: lineReadinessOf({ text, host, sharedTemporaryRoots: [] }),
			calls,
		}).toEqual({
			readiness: { state: 'refused', verb: null, reasons: [ONLY_HELP] },
			calls: [],
		})
	})

	it("W8 -h after -- -> not the help: the verb's own answer", () => {
		const { repository, host } = approvableLot()
		const text = `cd ${repository} && dialecte ${APPROVE} -- -h`

		expect(lineReadinessOf({ text, host })).toEqual({
			state: 'refused',
			verb: 'approve',
			reasons: ["the arguments are not lot approve's"],
		})
	})
})
