/** The help definition of `dialecte schema`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte schema`: its help entry. */
export const SCHEMA_DEFINITION = defineCommand({
	name: 'schema',
	entry: {
		family: 'Discover',
		summary: 'What an element may hold and where: parents, children, attributes',
		usage: ['dialecte schema <Tag> [--under <Parent>] [--package <name>] [--json]'],
		notes: [
			'parents, children with how often, attributes, type, documentation; an unknown tag answers the closest',
			'a tag declared several ways is printed per declaration, with the parents holding each; --under <Parent> picks the one that parent holds',
		],
		exitCodes: [],
		example: 'dialecte schema Bay',
	},
})
