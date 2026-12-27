/** The types of the hook's tdd step (`hook-tdd.ts`). */
import type { WorkingState } from '../gate-records/gate-records.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { PackageDeclaration } from '../tdd/package-declaration.types.ts'
import type { SyncOutputs, TddBase } from '../tdd/tdd.types.ts'
import type { StepResult } from './gate.types.ts'

/**
 * What the check of the frozen test code leaves the tdd step: the step it answers in place of the receipts, else why
 * it could not be fully made (absent: made and clean, or nothing to check).
 */
export type FrozenEditStep = { step: StepResult } | { unchecked?: string }

/** What the judgement of the receipts reads, once the working files are the commit. */
export type ReceiptsStepParams = {
	cwd: string
	packageJson: PackageJson
	base: TddBase | { failure: string }
	syncOutputs: SyncOutputs
	/** The declaration the run read once. */
	declaration: PackageDeclaration
	/** The working state the commit check already read. */
	working: WorkingState
}

/** A closed case not proven at the production committed: its line, and whether only a red can prove it. */
export type StaleCase = { line: string; needsRed: boolean }
