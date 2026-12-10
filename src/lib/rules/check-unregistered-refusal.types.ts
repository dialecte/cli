import type { RuleFinding } from './check-code-rules.types.ts'

/** The covered modules a package lists (cleaned package paths of existing files) and one finding per list problem. */
export type CoveredModules = {
	modules: readonly string[]
	findings: RuleFinding[]
}
