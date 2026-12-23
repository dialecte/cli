/** The help definition of `dialecte explain`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte explain`: its help entry. */
export const EXPLAIN_DEFINITION = defineCommand({
	name: 'explain',
	entry: {
		family: 'Discover',
		summary: 'What an error or diagnostic code means, when it is raised, the usual fix',
		usage: ['dialecte explain <code | key> [--package <name>] [--json]'],
		notes: [],
		exitCodes: [],
		example: 'dialecte explain CONCURRENT_TRANSACTION',
	},
})
