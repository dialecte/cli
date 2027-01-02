/**
 * The base-rejudge lot: a real vitest lot whose branch commits its test files, its base then moved (a commit on `main`
 * and a rebase), its case hashes read, and the ledger, the accept store and the lot file written whole.
 */
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { LOT_LINK_SEGMENTS } from '../src/lib/store/store.constants.ts'
import { appendAcceptLine } from '../src/lib/tdd/accept-evidence.ts'
import { appendRetiredLine } from '../src/lib/tdd/retired-reds.ts'
import { ledgerPath } from '../src/lib/tdd/tdd-files.ts'
import { readCaseHashes } from '../src/lib/tdd/tdd-state.ts'
import { OTHER_HASH } from './accept-standing-fixtures.constants.ts'
import { acceptLineOf, ledgerOf, receiptOf } from './accept-standing-fixtures.ts'
import {
	ACCEPT_REASON,
	ADD_FILE,
	ADDING,
	RECEIPT_AT,
	RED_AT,
} from './base-rejudge-lot.constants.ts'
import { git, writeFiles } from './scratch-repository.ts'
import { createBaseRedPackage } from './tdd-runners-base-red-workspace.ts'

import type { RetiredRedLine } from '../src/lib/tdd/retired-reds.types.ts'
import type { RunnerObserver, TddReceipt } from '../src/lib/tdd/tdd.types.ts'
import type { RejudgeScenario } from './base-rejudge-lot.types.ts'

/** The lot's worktree as the scenario leaves it. */
export async function baseRejudgeLot(scenario: RejudgeScenario): Promise<string> {
	const root = await createBaseRedPackage({
		runner: 'vitest',
		committed: { [ADD_FILE]: scenario.add ?? ADDING },
	})
	writeFiles({ root, files: scenario.branch })
	commit({ root, files: Object.keys(scenario.branch) })
	moveBase({ root, files: scenario.moved })
	await writeRecords({ root, scenario })
	return root
}

function commit(params: { root: string; files: string[] }): void {
	const { root, files } = params
	git({ root, args: ['add', '--', ...files] })
	git({ root, args: ['commit', '-q', '--no-verify', '-m', 'chore: a commit of the fixture'] })
}

/** A commit on `main` in the lot's repository, the lot's branch then rebased on it. */
function moveBase(params: { root: string; files: Record<string, string> }): void {
	const { root, files } = params
	const gitFolder = git({ root, args: ['rev-parse', '--path-format=absolute', '--git-common-dir'] })
	const repository = dirname(gitFolder.trim())
	writeFiles({ root: repository, files })
	commit({ root: repository, files: Object.keys(files) })
	git({ root, args: ['rebase', '-q', 'main'] })
}

/** The ledger, the accept store and the lot file, each at the case hashes read on the fixture. */
async function writeRecords(params: { root: string; scenario: RejudgeScenario }): Promise<void> {
	const { root, scenario } = params
	const { verdicts = [], accepts = [] } = scenario
	if (verdicts.length === 0) return
	const listing = await readCaseHashes({ root })
	if ('failure' in listing) throw new Error(listing.failure)
	function listed(label: string) {
		const found = 'hashes' in listing ? listing.hashes.get(label) : undefined
		if (!found) throw new Error(`the fixture lists no case ${label}`)
		return found
	}
	const receipts: TddReceipt[] = verdicts.map(function verdictReceiptOf(verdict) {
		const { testCase, caseHash } = listed(verdict.case)
		const receipt = receiptOf({
			kind: 'refused',
			caseHash,
			at: RECEIPT_AT,
			reason: verdict.reason,
			onLotBase: true,
		})
		return { ...receipt, ...testCase }
	})
	const lotFolder = realpathSync(join(root, ...LOT_LINK_SEGMENTS))
	if (scenario.retiredRed !== undefined) {
		const { testCase, caseHash } = listed(scenario.retiredRed)
		receipts.push({ ...receiptOf({ kind: 'red', caseHash, at: RED_AT }), ...testCase })
		const line = retirementOf(scenario.retiredRed)
		appendRetiredLine({ lotFolder, line: { ...line, at: scenario.retiredAt ?? line.at } })
	}
	writeFileSync(ledgerPath(root), `${JSON.stringify(ledgerOf(receipts))}\n`)
	for (const accept of accepts) {
		const { caseHash } = listed(accept.case)
		const line = acceptLineOf({
			evidence: accept.evidence,
			caseHash: accept.atOlderHash ? OTHER_HASH : caseHash,
		})
		appendAcceptLine({ lotFolder, line: { ...line, case: accept.case } })
	}
	const declared = scenario.declared ?? [...new Set(accepts.map((accept) => accept.case))]
	mkdirSync(join(root, '.dialecte'), { recursive: true })
	writeFileSync(
		join(root, '.dialecte', 'lot.json'),
		`${JSON.stringify({ accept: declared.map((label) => ({ case: label, reason: ACCEPT_REASON })) })}\n`,
	)
}

/** The retirement of the case's red written at `RED_AT`. */
function retirementOf(label: string): RetiredRedLine {
	return {
		kind: 'retired',
		package: '',
		case: label,
		redAt: RED_AT,
		through: RED_AT,
		reason: ACCEPT_REASON,
		by: 'person-a',
		at: RED_AT,
	}
}

/** An observer that counts the runner starts it is told of. */
export function countingObserver(): { observer: RunnerObserver; starts: () => number } {
	let starts = 0
	return {
		observer: {
			start: function countStart() {
				starts++
				return { finish: function ignoreFinish() {} }
			},
		},
		starts: () => starts,
	}
}
