import type { GateSource } from '../ci/local-check-steps.types.ts'
import type { CommandResult } from '../command-result.types.ts'
import type { GateStep } from '../gate/gate-config.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { PrintedText } from '../print/print.types.ts'

/** What a whole `tdd green` of a lot's worktree runs first: the declared hook list, and the source it comes from. */
export type GreenHookParts = {
	/** The run the parts open: a red runs some of the list's steps and stores no record. */
	verb: 'red' | 'green'
	/** The gate source, read once: the hook list is the base branch tip's in a lot. */
	source: GateSource
	/** The package.json the hook list is declared in (`source.hookPackageJson` else the lot's own). */
	packageJson: PackageJson
	/** The declared hook list (`resolveHookSteps`) without its counting (test) steps: the steps run, and what the record's key and step hashes cover. */
	hookSteps: GateStep[]
}

/** What `planGreenHookParts` answers: no part to run, the config error that refuses the green, or the parts. */
export type GreenHookPlan =
	| { kind: 'none' }
	| { kind: 'refused'; result: CommandResult }
	| { kind: 'parts'; parts: GreenHookParts }

/**
 * How the parts ended: passed, or failed (the result that ends the run). A red goes on past `forgiven` steps, whose
 * lines it shows.
 */
export type GreenHookRun =
	| { passed: true; forgiven?: { steps: string[]; output: PrintedText } }
	| { passed: false; result: CommandResult }
