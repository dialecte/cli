/** The help definition of `dialecte audit`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte audit`: its help entry. */
export const AUDIT_DEFINITION = defineCommand({
	name: 'audit',
	entry: {
		family: 'Maintain',
		summary: 'Render the public type surface and flag readability issues (C1-C6)',
		usage: ['dialecte audit [zero-config flags] [--format-config <path> | --no-format]'],
		notes: ['writes benchmarks/types/readability-audit.md'],
		exitCodes: [],
		example: 'dialecte audit',
	},
})
