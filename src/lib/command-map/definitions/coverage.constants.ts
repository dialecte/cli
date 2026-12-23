/** The help definition of `dialecte coverage`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte coverage`: its help entry. */
export const COVERAGE_DEFINITION = defineCommand({
	name: 'coverage',
	entry: {
		family: 'Maintain',
		summary:
			'Generate type-coverage probes (surface, valid calls, deep, full method surface with extensions)',
		usage: ['dialecte coverage [zero-config flags] [--format-config <path> | --no-format]'],
		notes: [],
		exitCodes: [],
		example: 'dialecte coverage',
	},
})
