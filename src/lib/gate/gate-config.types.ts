import type { GateSource } from '../ci/local-check-steps.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { StepResult } from './gate.types.ts'

/** One command of the gate. */
export type GateStep = {
	/** Shown on the step's line: `check`, `tests`. */
	name: string
	/** A shell command, run from the package root, its output unfiltered. */
	run: string
	/** `tests`: the step fails when its output counts no test. */
	counts?: 'tests'
	/**
	 * The step runs only the tests the change affects (`vitest run --changed`): when its runner says no
	 * test file is affected (a doc-only change), the step passes with a note instead of failing on zero.
	 */
	changedOnly?: boolean
	/** The package's `generatedDocs` are restored byte for byte after this step, whatever its result. */
	restoresGeneratedDocs?: boolean
	/** The step runs only what the change affects; its hash carries the mark. Never with `changedOnly`. */
	scoped?: boolean
	/** The step is heavy: a mark for the reader, left out of the command hash. */
	heavy?: boolean
	/** Set by the cli's resolution only, never read from package.json: the step comes from a default list. */
	isDefault?: true
	/** Set by the cli's resolution only: the reason `dialecte.gate.skip` / `dialecte.contrib.skip` gives for this default step. */
	optedOut?: string
	/** Set by the cli's resolution only: the step runs an npm script the package lacks. */
	unwired?: true
	/**
	 * Set by the cli's resolution only, never read from package.json: the command that regenerates what this step
	 * checks (`npm run <ns>:generate` for a step running `npm run <ns>:check`, when the package has that script); the
	 * gate runs it before reading its key.
	 */
	generator?: string
	/** Set by the cli's resolution only: the step comes from the repository's CI check job, not from a list. */
	fromCi?: true
	/** Set by the cli's resolution only: the step reads the gate's base commit (`BASE`). */
	readsBase?: true
	/** Set by the cli's resolution only: environment variables for this step alone, over the fixed environment. */
	environment?: Readonly<Record<string, string>>
}

/**
 * What a resolution of the gate lists reads: a gate source (the package.json and the CI check job read together), or
 * a package.json alone, which holds no CI check job.
 */
export type GateSourceInput = { source: GateSource } | { packageJson: PackageJson }

/** A run's steps once its base is known (`applyGateBase`), and the lines for the steps left to CI. */
export type BasedGateSteps = { steps: GateStep[]; lines: string[] }

/** What one generator of a run changed: the paths whose content it changed (new files included), sorted. */
export type GeneratorChange = { name: string; changed: string[] }

/** The state trees of the worktree before the first generator of a run and after the last. */
export type GeneratedTrees = { before: string; after: string }

/**
 * The generators a run ran, in order, the result of the one that failed (the later ones not run), and the trees around
 * them when they changed a file.
 */
export type GeneratorRuns = {
	runs: GeneratorChange[]
	failed?: StepResult
	generated?: GeneratedTrees
}

/** The lists of `dialecte.gate`, by name. */
export type GateListName = 'fast' | 'full' | 'release'

/** An npm script step of the cli's own package (`NPM_SCRIPT_STEP_PATTERN`): its script, the script's body and its arguments. */
export type NpmScriptStep = { script: string; body: string; args: string | undefined }
