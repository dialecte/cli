/** The help definition of `dialecte new`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte new`: its help entry. */
export const NEW_DEFINITION = defineCommand({
	name: 'new',
	entry: {
		family: 'Use',
		summary: 'Scaffold in the house style',
		usage: ['dialecte new verb <namespace> <query|transaction> <name> [--version <v>]'],
		notes: ['verb, types, red test (only: true), barrel export, namespace registration'],
		exitCodes: [],
		example: 'dialecte new verb parts query findPart',
	},
})
