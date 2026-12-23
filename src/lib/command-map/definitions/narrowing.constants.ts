/** The help definition of `dialecte narrowing`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte narrowing`: its help entry. */
export const NARROWING_DEFINITION = defineCommand({
	name: 'narrowing',
	entry: {
		family: 'Maintain',
		summary: 'Gate: assert schema-derived type narrowing still holds (IntelliSense safety net)',
		usage: ['dialecte narrowing [zero-config flags]'],
		notes: [],
		exitCodes: [],
		example: 'dialecte narrowing',
	},
})
