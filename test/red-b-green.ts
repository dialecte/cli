/**
 * The lines of a `tdd green` run of design RDB-1a step 3, built from the design's texts, and the time of a run at a
 * step (the `at` its refusal names).
 */
import { readPackageJson } from '../src/lib/package-json.ts'
import { checkTddReceipts } from '../src/lib/tdd/check-tdd-receipts.ts'
import { appendEntries, hashTestCode } from '../src/lib/tdd/tdd-files.ts'
import { tddIn } from './carry-tdd-workspace.ts'
import {
	GREEN_SUMMARY,
	OLDER_JUDGE_PRODUCTION_HASH,
	RED_OUTDATED_PIN,
} from './red-b-green.constants.ts'
import { filled, quotedCase, receiptsOfCase, statusLineOf } from './red-b-lot-lines.ts'
import { runTimeOf } from './red-b-outdated.ts'

/** The refusal of a case outdated by the red run of the `step`-th day, which froze `files`. */
export function redOutdatedLineOf(params: {
	id: string
	step: number
	files: string[]
	lot: string
}): string {
	return statusLineOf({
		label: 'refused',
		id: params.id,
		detail: filled(RED_OUTDATED_PIN, {
			at: runTimeOf(params.step).toISOString(),
			files: params.files.join(', '),
			lot: params.lot,
			quoted: quotedCase(params.id),
		}),
	})
}

/** The line of a case that went green. */
export function greenLineOf(id: string): string {
	return statusLineOf({ label: 'green', id })
}

/** The summary of a green run. */
export function greenSummaryOf(params: { green: number; refused: number }): string {
	return filled(GREEN_SUMMARY, { green: String(params.green), refused: String(params.refused) })
}

/** The summary line of a green output. */
export function greenSummaryLineOf(output: string): string | undefined {
	return output.split('\n').find((line) => line.startsWith('tdd green:'))
}

/**
 * A freeze the way a sibling's red run writes it, at the `step`-th day: each of `files` at the hash it holds on disk
 * now (the lot's ledger holds it as a red run's freeze would).
 */
export function freezeAtStep(params: { root: string; step: number; files: string[] }): void {
	appendEntries({
		root: params.root,
		entries: [
			{
				kind: 'freeze',
				files: Object.fromEntries(
					params.files.map((file) => [file, hashTestCode({ root: params.root, file })]),
				),
				at: runTimeOf(params.step).toISOString(),
			},
		],
	})
}

/**
 * A green the way an older judge wrote it over a freeze: the case's red, a freeze of its helper at the `freezeStep`-th
 * day, then this green at the `greenStep`-th (the receipt is the red's, as a green).
 */
export function olderJudgeGreenOf(params: {
	root: string
	id: string
	freezeStep: number
	greenStep: number
	files: string[]
}): void {
	const [red] = receiptsOfCase({ root: params.root, id: params.id })
	freezeAtStep({ root: params.root, step: params.freezeStep, files: params.files })
	appendEntries({
		root: params.root,
		entries: [
			{
				...red,
				kind: 'green',
				productionHash: OLDER_JUDGE_PRODUCTION_HASH,
				at: runTimeOf(params.greenStep).toISOString(),
			},
		],
	})
}

/** `tdd status` of the worktree. */
export function statusOf(root: string) {
	return tddIn({ cwd: root, argv: ['status'] })
}

/** Whether the gate's tdd step passes for the worktree's change. */
export async function gateTddStepPassesIn(root: string): Promise<boolean> {
	const check = await checkTddReceipts({ root, packageJson: readPackageJson(root) })
	return check.status === 'passed'
}
