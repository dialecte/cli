/**
 * What a red taken on production that went back on the lot's greens is refused on (LEH-SKW A3), read from the ledger:
 * the whole production state is one the lot left after a green, and the cases whose green guards the red. Pure: the
 * runs of the guard cases are the red's.
 */
import { caseLabel } from './case-id.ts'
import { lastIndexOf } from './case-status.ts'
import { advancesState } from './production-states.ts'
import { GUARD_RECEIPT_KINDS } from './tdd.constants.ts'

import type {
	GuardCase,
	ProductionState,
	RunCase,
	TddLedger,
	TddReceipt,
	WholeStateReturn,
} from './tdd.types.ts'

/**
 * The green that left the production state `production` is at now, when the ledger holds a receipt at that state and,
 * after the last of them, a green at another state; undefined when the state is the newest the lot reached. The lot
 * base's production (no production file changed) counts as held before the first receipt of a ledger recording this
 * base's states. With production states
 * recorded, only the receipts of the current base count (a lot committed before starts another story); a ledger
 * without them (an older run) is read whole. Refusals stand at no state: a refused rollback leaves the state put back.
 * `ledger` is read without voided receipts (`withoutRetired`).
 */
export function wholeStateReturnOf(params: {
	ledger: TddLedger
	production: ProductionState
}): WholeStateReturn | undefined {
	const { ledger, production } = params
	const states = ledger.production
	const ofBase = states?.[production.base]
	const receipts = ledger.entries.filter(
		(entry): entry is TddReceipt =>
			entry.kind !== 'freeze' &&
			entry.kind !== 'refused' &&
			(states === undefined ||
				(ofBase !== undefined && Object.hasOwn(ofBase, entry.productionHash))),
	)
	// the base's state is known held only where the ledger records the states of this base
	const atBase = ofBase !== undefined && Object.keys(production.files).length === 0
	const lastHere = receipts.map((receipt) => receipt.productionHash).lastIndexOf(production.hash)
	if (lastHere < 0 && !atBase) return undefined
	const green = receipts
		.slice(lastHere + 1)
		.find((receipt) => advancesState(receipt) && receipt.productionHash !== production.hash)
	return green === undefined ? undefined : { green }
}

/**
 * The cases that guard a red: each case of a changed test file (`files`) whose last guard receipt (green or flagged
 * `kept`) is the last receipt but refusals, with the case hash it proved and the time of its last green (the proof's own
 * when it has none). The group follows that last guard receipt: `refusing` when it was taken at another production than
 * `productionHash`, `ownProduction` when it was taken at this one (a failure there is not production's). A case gone or
 * moved has no changed file of its name; an edited case or one whose test code changed is left out by the caller, which
 * knows the case's hash and dependencies now. `ledger` is read without voided receipts (`withoutRetired`), here and in
 * `isGuardAt`.
 */
export function guardCasesOf(params: {
	ledger: TddLedger
	files: ReadonlySet<string>
	productionHash: string
}): { refusing: GuardCase[]; ownProduction: GuardCase[] } {
	const last = new Map<string, TddReceipt>()
	const lastGreen = new Map<string, TddReceipt>()
	for (const entry of params.ledger.entries) {
		if (entry.kind === 'freeze' || entry.kind === 'refused' || !params.files.has(entry.file))
			continue
		const label = caseLabel(entry)
		last.set(label, entry)
		if (entry.kind === 'green') lastGreen.set(label, entry)
	}
	const refusing: GuardCase[] = []
	const ownProduction: GuardCase[] = []
	for (const [label, receipt] of last) {
		if (!GUARD_RECEIPT_KINDS.includes(receipt.kind)) continue
		const { file, name, project } = receipt
		const guard: GuardCase = {
			testCase: { file, name, project },
			caseHash: receipt.caseHash,
			greenAt: (lastGreen.get(label) ?? receipt).at,
		}
		;(receipt.productionHash === params.productionHash ? ownProduction : refusing).push(guard)
	}
	return { refusing, ownProduction }
}

/**
 * Whether a guard taken at another production than `productionHash` still guards a red there: each of its dependencies
 * is at the bytes of its green (those of the newest freeze before the case's last receipt), or as its newest freeze
 * left it and not set here. A file is set here when the freeze that brought it to these bytes (the first of the
 * unbroken run of freezes at them) was written after that receipt by a red at this production, which left the case
 * out: that same red run again leaves it out too. A freeze that does not say its production never sets one.
 */
export function isGuardAt(params: {
	ledger: TddLedger
	guard: GuardCase
	/** The changed test code the case depends on, each at its hash now. */
	dependencies: ReadonlyMap<string, string>
	productionHash: string
}): boolean {
	const { entries } = params.ledger
	const label = caseLabel(params.guard.testCase)
	const receiptAt = lastIndexOf({
		entries,
		matches: (entry) =>
			entry.kind !== 'freeze' && entry.kind !== 'refused' && caseLabel(entry) === label,
	})
	return [...params.dependencies].every(function guardsOver([file, hash]) {
		const freezes = entries.flatMap((entry, index) =>
			entry.kind === 'freeze' && file in entry.files
				? [{ index, hash: entry.files[file], productionHash: entry.productionHash }]
				: [],
		)
		const atGreen = freezes.filter((freeze) => freeze.index < receiptAt).at(-1)
		if (atGreen?.hash === hash) return true
		if (freezes.at(-1)?.hash !== hash) return false
		const otherBytes = freezes.filter((freeze) => freeze.hash !== hash).at(-1)
		const setter = freezes[otherBytes ? freezes.indexOf(otherBytes) + 1 : 0]
		return setter.index < receiptAt || setter.productionHash !== params.productionHash
	})
}

/** The run's case of a guard at the hash its green proved; undefined when the run listed none (an edited case). */
export function guardRunCaseOf(params: {
	guard: GuardCase
	cases: readonly RunCase[]
}): RunCase | undefined {
	const label = caseLabel(params.guard.testCase)
	return params.cases.find(
		(testCase) => caseLabel(testCase) === label && testCase.caseHash === params.guard.caseHash,
	)
}
