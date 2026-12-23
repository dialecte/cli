/** The help definition of `dialecte members`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte members`: its help entry. */
export const MEMBERS_DEFINITION = defineCommand({
	name: 'members',
	entry: {
		family: 'Discover',
		summary: 'The members of an expression of the live types (doc.query, tx.lifecycle)',
		usage: ['dialecte members <expression> [--package <name>] [--version <v>] [--json]'],
		notes: [
			'one line per member of doc.query, doc.query.reference, tx.lifecycle.extract...; in an app, of the installed dialecte (--package / --version when several)',
		],
		exitCodes: [],
		example: 'dialecte members doc.query',
	},
})
