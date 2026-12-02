import type { PackageJson } from '../package-json.types.ts'

/** One step of the repository's CI check job that the gate can run locally, its cli invocation already rewritten. */
export type CiCheckStep = {
	/** The npm script (`skills:check`) or the cli words up to the first option (`changelog check`). */
	name: string
	/** The command, one line: a cli invocation starts with `dialecte`. */
	run: string
	/** The step's plain (`${{ }}`-free) `env` values. */
	environment?: Readonly<Record<string, string>>
	/** The step's `BASE` env expression: it reads the gate's base commit. */
	readsBase?: true
}

/** What the CI check job holds for a local run: its local steps, and the lines for what is left to CI or unreadable. */
export type CiCheckJob = {
	steps: readonly CiCheckStep[]
	/** `left to CI: <step name> (<why>)` and `CI check job unreadable: <file>` lines, in reading order. */
	lines: readonly string[]
}

/** What every resolution of the gate lists reads: the package's manifest and its CI check job, at the same files or tree. */
export type GateSource = {
	packageJson: PackageJson
	checkJob: CiCheckJob
}
